import hashlib
import logging
import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    Notification,
    NotificationChannel,
    NotificationStatus,
    NotificationType,
    utcnow,
)
from app.providers.email import EmailProvider, EmailSendError
from app.schemas import SendNotificationRequest

logger = logging.getLogger(__name__)

TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"

TEMPLATE_MAP = {
    NotificationType.ORDER_CONFIRMATION: "order_confirmation.html.j2",
    NotificationType.PAYMENT_SUCCESS: "payment_success.html.j2",
    NotificationType.PAYMENT_FAILED: "payment_failed.html.j2",
    NotificationType.ORDER_CANCELLED: "order_cancelled.html.j2",
    NotificationType.SHIPPING_UPDATE: "shipping_update.html.j2",
    NotificationType.DELIVERY_CONFIRMATION: "delivery_confirmation.html.j2",
    NotificationType.REFUND_CONFIRMATION: "refund_confirmation.html.j2",
    NotificationType.GENERIC: "generic.html.j2",
}

SUBJECT_MAP = {
    NotificationType.ORDER_CONFIRMATION: "Order #{order_id} confirmed",
    NotificationType.PAYMENT_SUCCESS: "Payment received for order #{order_id}",
    NotificationType.PAYMENT_FAILED: "Payment failed for order #{order_id}",
    NotificationType.ORDER_CANCELLED: "Order #{order_id} cancelled",
    NotificationType.SHIPPING_UPDATE: "Your order #{order_id} has shipped",
    NotificationType.DELIVERY_CONFIRMATION: "Order #{order_id} delivered",
    NotificationType.REFUND_CONFIRMATION: "Refund processed for order #{order_id}",
    NotificationType.GENERIC: "Notification",
}

_jinja = Environment(
    loader=FileSystemLoader(str(TEMPLATE_DIR)),
    autoescape=select_autoescape(["html", "j2"]),
)


def _dedup_key(req: SendNotificationRequest) -> str:
    raw = "|".join(
        [
            req.notification_type.value,
            req.channel.value,
            req.user_email.lower(),
            req.order_id or "",
            req.payment_id or "",
        ]
    )
    return hashlib.sha256(raw.encode()).hexdigest()


def _render(req: SendNotificationRequest) -> tuple[str, str]:
    """Render subject + HTML body. Context is merged with request fields so
    templates always have user_email/order_id/payment_id available."""
    ctx = {
        "user_email": req.user_email,
        "order_id": req.order_id,
        "payment_id": req.payment_id,
        **req.context,
    }
    template_name = TEMPLATE_MAP.get(req.notification_type, TEMPLATE_MAP[NotificationType.GENERIC])
    html = _jinja.get_template(template_name).render(**ctx)

    subject_tpl = SUBJECT_MAP.get(req.notification_type, SUBJECT_MAP[NotificationType.GENERIC])
    subject = subject_tpl.format_map(
        {k: (v if v is not None else "-") for k, v in ctx.items() if isinstance(v, str | int | float)}
    )
    subject = re.sub(r"\s+", " ", subject).strip()[:200]
    return subject, html


def _plain_text(html: str) -> str:
    """Cheap HTML→text fallback for the text/plain part."""
    text = re.sub(r"<style.*?</style>|<script.*?</script>", "", html, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


async def send_notification(
    db: Session, provider: EmailProvider, notification: Notification
) -> Notification:
    """Attempt delivery once. Updates status/retryCount/errorMessage.
    Returns the refreshed notification."""
    if notification.channel != NotificationChannel.EMAIL:
        notification.status = NotificationStatus.FAILED
        notification.error_message = f"Channel {notification.channel.value} not supported yet"
        db.commit()
        return notification

    notification.status = NotificationStatus.PROCESSING
    notification.retry_count += 1
    db.commit()

    try:
        html = _jinja.get_template(
            TEMPLATE_MAP.get(notification.notification_type, TEMPLATE_MAP[NotificationType.GENERIC])
        ).render(
            user_email=notification.user_email,
            order_id=notification.order_id,
            payment_id=notification.payment_id,
            message=notification.message,
            **(notification.context or {}),
        )
        await provider.send(
            to=notification.user_email,
            subject=notification.subject,
            html=html,
            text=_plain_text(html),
        )
        notification.status = NotificationStatus.SENT
        notification.sent_at = utcnow()
        notification.error_message = None
    except EmailSendError as exc:
        notification.status = NotificationStatus.FAILED
        notification.error_message = str(exc)[:1000]
        logger.warning("Notification %s send failed: %s", notification.id, exc)
    except Exception as exc:  # template/render bugs — also retryable
        notification.status = NotificationStatus.FAILED
        notification.error_message = f"Internal render error: {type(exc).__name__}"
        logger.exception("Notification %s render/send error", notification.id)

    db.commit()
    return notification


async def create_notification(
    db: Session, provider: EmailProvider, req: SendNotificationRequest
) -> tuple[Notification, bool]:
    """Create (or return existing on dedup hit) and attempt immediate send.
    Returns (notification, duplicate)."""
    subject, html = _render(req)
    # Store a short text summary in `message` — the HTML is re-rendered at
    # send time from the stored fields, keeping the row self-contained.
    message = _plain_text(html)[:2000]

    notification = Notification(
        user_email=str(req.user_email),
        order_id=req.order_id,
        payment_id=req.payment_id,
        notification_type=req.notification_type,
        channel=req.channel,
        subject=subject,
        message=message,
        context=req.context,
        dedup_key=_dedup_key(req),
    )
    db.add(notification)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.execute(
            select(Notification).where(Notification.dedup_key == _dedup_key(req))
        ).scalar_one()
        return existing, True

    await send_notification(db, provider, notification)
    return notification, False


async def retry_notification(
    db: Session, provider: EmailProvider, notification: Notification
) -> Notification:
    """Manual retry — allowed while under the retry cap."""
    if notification.status == NotificationStatus.SENT:
        return notification
    if notification.retry_count >= settings.max_retry_count:
        notification.status = NotificationStatus.FAILED
        notification.error_message = (
            notification.error_message or ""
        ) + f" | max retries ({settings.max_retry_count}) reached"
        db.commit()
        return notification
    return await send_notification(db, provider, notification)


async def process_pending_retries(db: Session, provider: EmailProvider) -> int:
    """Worker pass: retry FAILED notifications under the cap."""
    rows = db.execute(
        select(Notification).where(
            Notification.status == NotificationStatus.FAILED,
            Notification.retry_count < settings.max_retry_count,
        )
    ).scalars().all()
    for n in rows:
        await send_notification(db, provider, n)
    return len(rows)
