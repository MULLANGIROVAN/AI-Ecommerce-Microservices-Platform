import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.eureka import eureka_loop
from app.routers.recommendations import router
from app.routers.support import router as support_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop_event = asyncio.Event()
    tasks = [asyncio.create_task(eureka_loop(stop_event), name="eureka")]
    logger.info("ai-recommendation-service started on port %s", settings.port)
    try:
        yield
    finally:
        stop_event.set()
        done, pending = await asyncio.wait(tasks, timeout=5)
        for t in pending:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title="AI Recommendation Service", lifespan=lifespan)
app.include_router(router)
app.include_router(support_router)

_ERROR_LABELS = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    409: "Conflict",
    422: "Validation Failed",
    429: "Too Many Requests",
    503: "Service Unavailable",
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
    return {"service": "ai-recommendation-service", "status": "UP"}
