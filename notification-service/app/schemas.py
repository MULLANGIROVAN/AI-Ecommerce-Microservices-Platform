import re
import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import NotificationChannel, NotificationStatus, NotificationType


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_email: str
    order_id: str | None
    payment_id: str | None
    notification_type: NotificationType
    channel: NotificationChannel
    subject: str
    message: str
    status: NotificationStatus
    retry_count: int
    error_message: str | None
    created_at: datetime
    updated_at: datetime
    sent_at: datetime | None


class SendNotificationRequest(BaseModel):
    """Internal service-to-service request — callers are trusted services,
    so user_email is accepted here (never exposed to end users)."""

    user_email: EmailStr
    notification_type: NotificationType
    channel: NotificationChannel = NotificationChannel.EMAIL
    order_id: str | None = Field(default=None, max_length=64)
    payment_id: str | None = Field(default=None, max_length=64)
    # Free-form context used to render the template (amount, items, tracking
    # number, failure reason, etc.). Missing keys fall back to placeholders.
    context: dict[str, Any] = Field(default_factory=dict)

    @field_validator("order_id", "payment_id")
    @classmethod
    def _no_control_chars(cls, v: str | None) -> str | None:
        # These values are interpolated into the email Subject header —
        # CR/LF would allow header injection.
        if v is not None and re.search(r"[\r\n\x00-\x1f\x7f]", v):
            raise ValueError("must not contain control characters")
        return v

    @field_validator("context")
    @classmethod
    def _context_size_cap(cls, v: dict[str, Any]) -> dict[str, Any]:
        # Context is persisted as JSON — cap it so a caller can't bloat rows.
        import json

        if len(json.dumps(v, default=str)) > 4096:
            raise ValueError("context payload too large (max 4KB)")
        return v


class SendNotificationResponse(BaseModel):
    id: uuid.UUID
    status: NotificationStatus
    duplicate: bool = False
    simulated: bool = False


class NotificationPage(BaseModel):
    content: list[NotificationOut]
    page: int
    size: int
    total_elements: int
    total_pages: int
