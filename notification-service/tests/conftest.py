import os
import uuid

# Test env must be set before app modules read settings.
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("JWT_SECRET", "test-secret")
os.environ.setdefault("INTERNAL_SERVICE_TOKEN", "test-internal-token")
os.environ.setdefault("EMAIL_PROVIDER", "console")

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.db import Base, get_db
from app.main import app
from app.providers.email import EmailProvider, EmailSendError, get_provider

JWT_SECRET = "test-secret"
INTERNAL_TOKEN = "test-internal-token"
ALICE = "alice@example.com"
BOB = "bob@example.com"


class FakeProvider(EmailProvider):
    name = "fake"
    simulated = False

    def __init__(self):
        self.sent = []
        self.fail_next = 0

    async def send(self, to, subject, html, text, message_id=None):
        if self.fail_next > 0:
            self.fail_next -= 1
            raise EmailSendError("provider timeout")
        self.sent.append({"to": to, "subject": subject, "html": html, "text": text})
        return f"fake:{to}"


@pytest.fixture()
def provider():
    return FakeProvider()


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()


@pytest.fixture()
def client(db_session, provider):
    def override_db():
        yield db_session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_provider] = lambda: provider
    yield TestClient(app)
    app.dependency_overrides.clear()


def token(email=ALICE, role="USER", secret=JWT_SECRET):
    import time

    return jwt.encode(
        {"sub": email, "role": role, "exp": int(time.time()) + 3600},
        secret,
        algorithm="HS256",
    )


def auth(email=ALICE, role="USER"):
    return {"Authorization": f"Bearer {token(email, role)}"}


def internal_headers():
    return {"X-Internal-Token": INTERNAL_TOKEN, "Content-Type": "application/json"}


def send_payload(email=ALICE, **overrides):
    body = {
        "user_email": email,
        "notification_type": "ORDER_CONFIRMATION",
        "order_id": "ord-1",
        "context": {"total_amount": "100.00", "currency": "INR"},
    }
    body.update(overrides)
    return body
