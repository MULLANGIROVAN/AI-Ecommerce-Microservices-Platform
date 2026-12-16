import asyncio
import logging

from sqlalchemy.orm import Session

from app.config import settings
from app.providers.email import get_email_provider
from app.services.notifications import process_pending_retries

logger = logging.getLogger(__name__)


async def retry_worker(db_factory, stop_event: asyncio.Event) -> None:
    """Background loop: retry FAILED notifications under the retry cap.
    Designed so a Kafka consumer can later call the same service functions
    instead of this polling loop."""
    provider = get_email_provider()
    while not stop_event.is_set():
        try:
            db: Session = db_factory()
            try:
                await process_pending_retries(db, provider)
            finally:
                db.close()
        except Exception:
            logger.exception("Notification retry worker pass failed")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=settings.retry_interval_seconds)
        except asyncio.TimeoutError:
            pass
