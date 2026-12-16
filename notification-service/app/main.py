import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text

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
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title="Notification Service", lifespan=lifespan)
app.include_router(router)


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
