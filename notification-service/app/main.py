import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import models  # noqa: F401 — registers tables on Base.metadata
from app.config import settings
from app.db import Base, SessionLocal, engine
from app.eureka import eureka_loop
from app.routers.notifications import router
from app.services.worker import retry_worker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Dev-friendly schema bootstrap (mirrors `migrate deploy` in the Node
    # services). Production should switch to Alembic-managed migrations.
    Base.metadata.create_all(engine)

    stop_event = asyncio.Event()
    tasks = [
        asyncio.create_task(eureka_loop(stop_event), name="eureka"),
        asyncio.create_task(retry_worker(SessionLocal, stop_event), name="retry-worker"),
    ]
    logger.info("notification-service started on port %s", settings.port)
    try:
        yield
    finally:
        stop_event.set()
        # Give tasks a moment to finish cleanly — eureka_loop deregisters
        # on stop_event; cancelling immediately could interrupt that call.
        done, pending = await asyncio.wait(tasks, timeout=5)
        for t in pending:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title="Notification Service", lifespan=lifespan)
app.include_router(router)

_ERROR_LABELS = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    409: "Conflict",
    422: "Validation Failed",
    429: "Too Many Requests",
}


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Uniform error shape matching the other services:
    {status, error, message} — never FastAPI's default {detail}."""
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "status": exc.status_code,
            "error": _ERROR_LABELS.get(exc.status_code, "Error"),
            "message": detail,
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = {
        ".".join(str(loc) for loc in e["loc"]): e["msg"] for e in exc.errors()
    }
    return JSONResponse(
        status_code=422,
        content={
            "status": 422,
            "error": "Validation Failed",
            "message": "Invalid request",
            "details": errors,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    # Never leak internals — consistent error shape with other services.
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "status": 500,
            "error": "Internal Server Error",
            "message": "An unexpected error occurred",
        },
    )


@app.get("/")
async def root():
    return {"service": "notification-service", "status": "UP"}
