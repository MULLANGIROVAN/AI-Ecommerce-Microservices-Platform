import asyncio
import uuid

import jwt
import pytest
from fastapi.testclient import TestClient

from app.main import app

from app.models import Notification, NotificationStatus
from app.services.notifications import process_pending_retries, retry_notification
from tests.conftest import (
    ALICE,
    BOB,
    INTERNAL_TOKEN,
    JWT_SECRET,
    auth,
    internal_headers,
    send_payload,
    token,
)

BASE = "/api/notifications"


def test_send_creates_and_sends_notification(client, provider, db_session):
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload())
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "SENT"
    assert body["duplicate"] is False
    assert body["simulated"] is False
    assert len(provider.sent) == 1
    assert provider.sent[0]["to"] == ALICE
    assert "ord-1" in provider.sent[0]["subject"]

    n = db_session.get(Notification, uuid.UUID(body["id"]))
    assert n.status == NotificationStatus.SENT
    assert n.sent_at is not None


def test_send_requires_internal_token(client):
    res = client.post(f"{BASE}/send", json=send_payload())
    assert res.status_code == 401
    res = client.post(
        f"{BASE}/send",
        headers={"X-Internal-Token": "wrong", "Content-Type": "application/json"},
        json=send_payload(),
    )
    assert res.status_code == 401
    # A customer JWT must NOT unlock the internal endpoint.
    res = client.post(f"{BASE}/send", headers=auth(), json=send_payload())
    assert res.status_code == 401


def test_send_rejects_invalid_payload(client):
    res = client.post(
        f"{BASE}/send",
        headers=internal_headers(),
        json={"user_email": "not-an-email", "notification_type": "ORDER_CONFIRMATION"},
    )
    assert res.status_code == 422
    res = client.post(
        f"{BASE}/send",
        headers=internal_headers(),
        json={"user_email": ALICE, "notification_type": "NOT_A_TYPE"},
    )
    assert res.status_code == 422


def test_duplicate_event_returns_existing(client, provider):
    payload = send_payload()
    r1 = client.post(f"{BASE}/send", headers=internal_headers(), json=payload)
    r2 = client.post(f"{BASE}/send", headers=internal_headers(), json=payload)
    assert r1.status_code == 201
    assert r2.status_code == 200  # duplicate -> 200, not 201
    assert r1.json()["id"] == r2.json()["id"]
    assert r2.json()["duplicate"] is True
    assert len(provider.sent) == 1  # no second email


def test_provider_failure_marks_failed_and_retry_recovers(client, provider, db_session):
    provider.fail_next = 1
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload())
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "FAILED"

    n = db_session.get(Notification, uuid.UUID(body["id"]))
    assert n.error_message

    # Manual retry succeeds.
    res = client.post(f"{BASE}/{body['id']}/retry", headers=auth())
    assert res.status_code == 200
    assert res.json()["status"] == "SENT"


def test_max_retry_limit(client, provider, db_session):
    from app.config import settings

    provider.fail_next = 10
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload())
    nid = res.json()["id"]
    n = db_session.get(Notification, uuid.UUID(nid))

    # Simulate worker retries until cap (max_retry_count=3 total attempts).
    for _ in range(settings.max_retry_count + 2):
        n = retry_notification_sync(db_session, provider, n)

    assert n.status == NotificationStatus.FAILED
    assert n.retry_count <= settings.max_retry_count


def retry_notification_sync(db, provider, n):
    import asyncio

    return asyncio.run(retry_notification(db, provider, n))


def test_my_notifications_only_own(client):
    client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload(ALICE))
    client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload(BOB, order_id="ord-2"))

    res = client.get(f"{BASE}/my-notifications", headers=auth(ALICE))
    assert res.status_code == 200
    data = res.json()
    assert data["total_elements"] == 1
    assert data["content"][0]["user_email"] == ALICE


def test_get_notification_owner_admin_and_forbidden(client):
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload(ALICE))
    nid = res.json()["id"]

    assert client.get(f"{BASE}/{nid}", headers=auth(ALICE)).status_code == 200
    assert client.get(f"{BASE}/{nid}", headers=auth(BOB)).status_code == 403
    assert client.get(f"{BASE}/{nid}", headers=auth(BOB, "ADMIN")).status_code == 200
    assert client.get(f"{BASE}/{nid}").status_code == 401
    assert client.get(f"{BASE}/{uuid.uuid4()}", headers=auth(ALICE)).status_code == 404


def test_invalid_jwt_rejected(client):
    bad = jwt.encode(
        {"sub": ALICE, "role": "USER", "exp": 9999999999}, "wrong-secret", algorithm="HS256"
    )
    assert client.get(f"{BASE}/my-notifications", headers={"Authorization": f"Bearer {bad}"}).status_code == 401
    assert client.get(f"{BASE}/my-notifications", headers={"Authorization": "Bearer garbage"}).status_code == 401
    # Token without exp must be rejected (audit L1).
    import time

    no_exp = jwt.encode({"sub": ALICE, "role": "USER"}, JWT_SECRET, algorithm="HS256")
    assert client.get(f"{BASE}/my-notifications", headers={"Authorization": f"Bearer {no_exp}"}).status_code == 401


def test_retry_only_failed_or_pending(client, provider):
    # SENT notification — retry is a no-op, no extra send.
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload())
    nid = res.json()["id"]
    res = client.post(f"{BASE}/{nid}/retry", headers=auth())
    assert res.json()["status"] == "SENT"
    assert len(provider.sent) == 1


def test_concurrent_retries_send_only_once(client, provider, db_session):
    """M1: two actors retrying the same FAILED row must not double-send."""
    import asyncio

    provider.fail_next = 1
    res = client.post(f"{BASE}/send", headers=internal_headers(), json=send_payload())
    nid = res.json()["id"]
    n = db_session.get(Notification, uuid.UUID(nid))
    assert n.status == NotificationStatus.FAILED

    # Simulate worker + manual retry racing on the same row.
    row_a = db_session.get(Notification, n.id)
    row_b = db_session.get(Notification, n.id)
    asyncio.run(_race_retry(db_session, provider, row_a, row_b))
    assert len(provider.sent) == 1  # only one actual send succeeded


async def _race_retry(db, provider, a, b):
    from app.services.notifications import retry_notification

    await asyncio.gather(
        retry_notification(db, provider, a),
        retry_notification(db, provider, b),
    )


def test_stale_processing_reclaimed_by_worker(client, provider, db_session):
    """H2: a row stuck in PROCESSING past the timeout returns to FAILED."""
    import asyncio
    from datetime import datetime, timedelta, timezone

    from app.models import NotificationChannel, NotificationType
    from app.services.notifications import process_pending_retries

    stale = Notification(
        user_email=ALICE,
        notification_type=NotificationType.ORDER_CONFIRMATION,
        channel=NotificationChannel.EMAIL,
        subject="s",
        message="m",
        status=NotificationStatus.PROCESSING,
        retry_count=1,
        dedup_key=uuid.uuid4().hex + uuid.uuid4().hex,
        updated_at=datetime.now(timezone.utc) - timedelta(hours=1),
    )
    db_session.add(stale)
    db_session.commit()

    asyncio.run(process_pending_retries(db_session, provider))
    db_session.expire_all()
    row = db_session.get(Notification, stale.id)
    # Reclaimed -> retried -> SENT by the fake provider.
    assert row.status == NotificationStatus.SENT
    assert len(provider.sent) == 1


def test_non_email_channel_is_terminal(client, provider, db_session):
    """H1: SMS/PUSH notifications fail permanently — worker must not retry."""
    import asyncio
    from app.models import NotificationChannel
    from app.services.notifications import process_pending_retries

    res = client.post(
        f"{BASE}/send",
        headers=internal_headers(),
        json=send_payload(channel="SMS"),
    )
    assert res.status_code == 201
    nid = res.json()["id"]

    for _ in range(3):
        asyncio.run(process_pending_retries(db_session, provider))
    db_session.expire_all()
    row = db_session.get(Notification, uuid.UUID(nid))
    assert row.status == NotificationStatus.FAILED
    assert row.retry_count >= 3  # at cap -> worker query excludes it


def test_database_failure_returns_500_without_leak(client, db_session, provider):
    # A client that doesn't re-raise server exceptions, so we can inspect
    # the actual 500 response body.
    strict_client = TestClient(app, raise_server_exceptions=False)

    def bad_db():
        raise RuntimeError("db exploded: password=hunter2")
        yield  # pragma: no cover

    from app.db import get_db as real_get_db

    app.dependency_overrides[real_get_db] = bad_db
    try:
        res = strict_client.get(f"{BASE}/my-notifications", headers=auth())
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 500
    assert "hunter2" not in res.text
    assert res.json()["error"] == "Internal Server Error"
