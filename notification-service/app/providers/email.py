import hashlib
import logging
import smtplib
from email.message import EmailMessage
from email.utils import format_datetime
import datetime

import aiosmtplib

from app.config import settings

logger = logging.getLogger(__name__)


class EmailSendError(Exception):
    """Raised when the provider rejects or times out — caller marks FAILED."""


class EmailProvider:
    name = "base"
    simulated = False

    async def send(
        self, to: str, subject: str, html: str, text: str, message_id: str | None = None
    ) -> str:
        raise NotImplementedError


class SmtpProvider(EmailProvider):
    name = "smtp"

    async def send(
        self, to: str, subject: str, html: str, text: str, message_id: str | None = None
    ) -> str:
        message = EmailMessage()
        message["From"] = f"{settings.email_from_name} <{settings.email_from}>"
        message["To"] = to
        message["Subject"] = subject
        # Deterministic Message-ID lets downstream systems dedup if a retry
        # delivers the same notification twice (at-least-once semantics).
        if message_id:
            message["Message-ID"] = f"<{message_id}@notification-service>"
        else:
            message["Date"] = format_datetime(datetime.datetime.now(datetime.timezone.utc))
        message.set_content(text)
        message.add_alternative(html, subtype="html")

        try:
            await aiosmtplib.send(
                message,
                hostname=settings.smtp_host,
                port=settings.smtp_port,
                username=settings.smtp_username or None,
                password=settings.smtp_password or None,
                start_tls=settings.smtp_use_tls,
                timeout=settings.smtp_timeout_seconds,
            )
        except (aiosmtplib.SMTPException, smtplib.SMTPException, OSError, TimeoutError) as exc:
            # Never leak credentials/host details into stored error messages.
            raise EmailSendError(f"SMTP delivery failed: {type(exc).__name__}") from exc
        return f"smtp:{to}:{subject[:40]}"


class ConsoleProvider(EmailProvider):
    """Development provider — logs the email instead of delivering it.
    Responses are flagged simulated:true; no real email is sent."""

    name = "console"
    simulated = True

    async def send(
        self, to: str, subject: str, html: str, text: str, message_id: str | None = None
    ) -> str:
        # Dev provider: log metadata only — the body can contain PII and
        # must not land in logs even in development.
        domain = to.rsplit("@", 1)[-1] if "@" in to else "unknown"
        logger.info(
            "[console-email] to=***@%s subject=%s body_chars=%d",
            domain, subject, len(text),
        )
        return f"console:{to}:{subject[:40]}"


_provider: EmailProvider | None = None


def get_email_provider() -> EmailProvider:
    """Process-wide provider instance (settings are static per process)."""
    global _provider
    if _provider is None:
        _provider = (
            SmtpProvider() if settings.email_provider.lower() == "smtp" else ConsoleProvider()
        )
    return _provider


def get_provider() -> EmailProvider:
    """FastAPI dependency — same instance, overridable in tests."""
    return get_email_provider()
