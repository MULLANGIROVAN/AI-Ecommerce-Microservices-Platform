import time

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.routers.recommendations import get_service
from app.security import get_current_user
from tests.test_service import FakeOrderClient, FakeProductClient, p
from app.engine import OrderRecord
from app.services.recommendations import RecommendationService


def make_token(sub="user@x.com", role="USER", exp_offset=3600, secret=None,
               algorithm="HS256", omit=()):
    now = int(time.time())
    payload = {"sub": sub, "role": role, "iat": now,
               "exp": now + exp_offset}
    for k in omit:
        payload.pop(k, None)
    return jwt.encode(payload, secret or settings.jwt_secret, algorithm=algorithm)


@pytest.fixture
def client():
    return TestClient(app)


# ---------- auth ----------

def test_health_is_public(client):
    res = client.get("/api/recommendations/health")
    assert res.status_code == 200
    assert res.json()["status"] == "UP"


def test_personalized_requires_auth(client):
    assert client.get("/api/recommendations/personalized").status_code == 401
    assert client.get("/api/recommendations/personalized",
                      headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_expired_token_rejected(client):
    token = make_token(exp_offset=-10)
    res = client.get("/api/recommendations/personalized",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert res.json()["error"] == "Unauthorized"


def test_token_without_exp_rejected(client):
    token = make_token(omit=("exp",))
    res = client.get("/api/recommendations/personalized",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


def test_wrong_secret_rejected(client):
    token = make_token(secret="wrong-secret")
    res = client.get("/api/recommendations/personalized",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


def test_alg_none_rejected(client):
    # Unsigned JWT (alg=none) must never be accepted.
    import base64, json as _json
    def b64(d):
        return base64.urlsafe_b64encode(_json.dumps(d).encode()).rstrip(b"=").decode()
    now = int(time.time())
    token = f"{b64({'alg': 'none', 'typ': 'JWT'})}.{b64({'sub': 'x@x.com', 'exp': now + 3600})}."
    res = client.get("/api/recommendations/personalized",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


# ---------- endpoints with stubbed service ----------

@pytest.fixture
def stubbed():
    target = p(1, "running shoes", "run fast", "sports", price=49.9)
    catalog = [target, p(2, "running socks", "sports gear", "sports", price=9.9)]
    orders = [OrderRecord(id="o1", status="DELIVERED", items=((1, 1),))]
    pc = FakeProductClient(catalog, {1: target})
    oc = FakeOrderClient(mine=orders, all_orders=orders)
    svc = RecommendationService(pc, oc)
    app.dependency_overrides[get_service] = lambda: svc
    yield svc
    app.dependency_overrides.clear()


def test_similar_endpoint(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/similar/1",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    body = res.json()
    assert body["algorithm"] == "content-based"
    assert body["items"][0]["product_id"] == 2
    assert "score" in body["items"][0]


def test_similar_unknown_product(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/similar/999",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["items"] == []


def test_personalized_endpoint(client, stubbed):
    token = make_token(sub="buyer@x.com")
    res = client.get("/api/recommendations/personalized?limit=5",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    body = res.json()
    assert body["scope"] == "user"


def test_trending_endpoint(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/trending",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["scope"] == "global"


def test_fbt_endpoint(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/frequently-bought-together/1",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200


def test_limit_validation(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/trending?limit=0",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 422
    res = client.get("/api/recommendations/trending?limit=999",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 422


def test_invalid_product_id_type(client, stubbed):
    token = make_token()
    res = client.get("/api/recommendations/similar/abc",
                     headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 422


def test_error_shape_is_consistent(client):
    res = client.get("/api/recommendations/personalized",
                     headers={"Authorization": "Bearer bad"})
    body = res.json()
    assert set(body) == {"status", "error", "message"}
    assert body["status"] == 401
