from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Notification, NotificationStatus
from app.providers.email import EmailProvider, get_provider
from app.schemas import (
    NotificationOut,
    NotificationPage,
    SendNotificationRequest,
    SendNotificationResponse,
)
from app.security import (
    CurrentUser,
    assert_owner_or_admin,
    get_current_user,
    get_notification_or_404,
    require_internal_token,
)
from app.services.notifications import (
    create_notification,
    retry_notification,
)

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def _out(n: Notification) -> NotificationOut:
    return NotificationOut.model_validate(n)


@router.get("/health")
async def health():
    return {"status": "UP", "service": "notification-service"}


@router.post("/send", response_model=SendNotificationResponse)
async def send(
    req: SendNotificationRequest,
    response: Response,
    db: Session = Depends(get_db),
    _: None = Depends(require_internal_token),
    provider: EmailProvider = Depends(get_provider),
):
    """Internal endpoint for order/payment services — service-to-service
    auth via X-Internal-Token, NOT a public endpoint."""
    notification, duplicate = await create_notification(db, provider, req)
    response.status_code = 200 if duplicate else 201
    return SendNotificationResponse(
        id=notification.id,
        status=notification.status,
        duplicate=duplicate,
        simulated=provider.simulated,
    )


@router.get("/my-notifications", response_model=NotificationPage)
async def my_notifications(
    page: int = Query(default=0, ge=0),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    base = select(Notification).where(
        Notification.user_email == user.email.lower()
    )
    total = db.execute(
        select(func.count()).select_from(base.subquery())
    ).scalar_one()
    rows = db.execute(
        base.order_by(Notification.created_at.desc())
        .offset(page * size)
        .limit(size)
    ).scalars().all()
    total_pages = (total + size - 1) // size if total else 0
    return NotificationPage(
        content=[_out(n) for n in rows],
        page=page,
        size=size,
        total_elements=total,
        total_pages=total_pages,
    )


@router.get("/{notification_id}", response_model=NotificationOut)
async def get_notification(
    notification_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    notification = get_notification_or_404(notification_id, db)
    assert_owner_or_admin(notification, user)
    return _out(notification)


@router.post("/{notification_id}/retry", response_model=NotificationOut)
async def retry(
    notification_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
    provider: EmailProvider = Depends(get_provider),
):
    notification = get_notification_or_404(notification_id, db)
    assert_owner_or_admin(notification, user)
    if notification.status == NotificationStatus.SENT:
        return _out(notification)
    notification = await retry_notification(db, provider, notification)
    return _out(notification)
