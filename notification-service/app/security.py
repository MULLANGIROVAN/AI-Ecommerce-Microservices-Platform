import hmac
from dataclasses import dataclass

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import Notification

bearer = HTTPBearer(auto_error=False)

JWT_ALGORITHMS = ["HS256", "HS384", "HS512"]


@dataclass
class CurrentUser:
    email: str
    role: str | None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> CurrentUser:
    """Verify the JWT issued by auth-service — same secret and HS* family
    as the Node/Java services. Identity comes from the `sub` claim only."""
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or invalid Authorization header")
    try:
        decoded = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=JWT_ALGORITHMS,
            # Require exp+sub — PyJWT only validates exp if present, so a
            # token without it would otherwise never expire.
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")

    email = decoded.get("sub")
    if not email:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    return CurrentUser(email=email, role=decoded.get("role"))


def require_internal_token(
    x_internal_token: str | None = Header(default=None),
) -> None:
    """Service-to-service auth — same X-Internal-Token pattern as the
    order/payment services (H1 fix)."""
    expected = settings.internal_service_token
    if not expected or not x_internal_token or not hmac.compare_digest(
        x_internal_token, expected
    ):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid internal token")


def get_notification_or_404(
    notification_id: str,
    db: Session = Depends(get_db),
) -> Notification:
    try:
        import uuid as _uuid

        nid = _uuid.UUID(notification_id)
    except ValueError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    notification = db.get(Notification, nid)
    if notification is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    return notification


def assert_owner_or_admin(notification: Notification, user: CurrentUser) -> None:
    # Emails are stored lowercase; compare case-insensitively so a JWT sub
    # with different casing doesn't produce a false 403.
    if notification.user_email.lower() != user.email.lower() and user.role != "ADMIN":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this notification")
