import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Enum, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NotificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    SENT = "SENT"
    FAILED = "FAILED"


class NotificationChannel(str, enum.Enum):
    EMAIL = "EMAIL"
    SMS = "SMS"
    PUSH = "PUSH"
    # In-app inbox only — the persisted row IS the delivery; no provider call.
    IN_APP = "IN_APP"


class NotificationType(str, enum.Enum):
    ORDER_CONFIRMATION = "ORDER_CONFIRMATION"
    PAYMENT_SUCCESS = "PAYMENT_SUCCESS"
    PAYMENT_FAILED = "PAYMENT_FAILED"
    ORDER_CANCELLED = "ORDER_CANCELLED"
    SHIPPING_UPDATE = "SHIPPING_UPDATE"
    DELIVERY_CONFIRMATION = "DELIVERY_CONFIRMATION"
    REFUND_CONFIRMATION = "REFUND_CONFIRMATION"
    # Generic fallback for types without a dedicated template.
    GENERIC = "GENERIC"


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_email: Mapped[str] = mapped_column(String(255), index=True)
    order_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    payment_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    notification_type: Mapped[NotificationType] = mapped_column(Enum(NotificationType))
    channel: Mapped[NotificationChannel] = mapped_column(
        Enum(NotificationChannel), default=NotificationChannel.EMAIL
    )
    subject: Mapped[str] = mapped_column(String(500))
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[NotificationStatus] = mapped_column(
        Enum(NotificationStatus), default=NotificationStatus.PENDING, index=True
    )
    retry_count: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Template context (amount, tracking number, etc.) — persisted so retries
    # re-render identically.
    context: Mapped[dict] = mapped_column(JSON, default=dict)
    # Dedup key: sha256(type|email|orderId|paymentId|channel). Unique so an
    # event delivered twice produces one notification.
    dedup_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint("dedup_key", name="uq_notifications_dedup_key"),
    )
