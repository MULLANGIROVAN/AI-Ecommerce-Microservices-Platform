import pytest

from app.clients import DependencyError
from app.engine import OrderRecord, ProductInfo
from app.services.recommendations import RecommendationService


def p(pid, name="", desc="", category=None, stock=None, price=10.0):
    return ProductInfo(id=pid, name=name, description=desc, price=price,
                       category=category, stock_quantity=stock)


class FakeProductClient:
    def __init__(self, catalog=None, products=None, fail=False):
        self.catalog = catalog if catalog is not None else []
        self.products = products or {}
        self.fail = fail

    async def fetch_catalog(self):
        if self.fail:
            raise DependencyError("down")
        return self.catalog

    async def get_product(self, pid):
        if self.fail:
            raise DependencyError("down")
        return self.products.get(pid)


class FakeOrderClient:
    def __init__(self, mine=None, all_orders=None, all_forbidden=False, fail=False):
        self.mine = mine if mine is not None else []
        self.all_orders = all_orders
        self.all_forbidden = all_forbidden
        self.fail = fail
        self.tokens_seen = []

    async def get_my_orders(self, token):
        self.tokens_seen.append(token)
        if self.fail:
            raise DependencyError("down")
        return self.mine

    async def get_all_orders_first_page(self, token):
        self.tokens_seen.append(token)
        if self.fail:
            raise DependencyError("down")
        if self.all_forbidden:
            return None
        return self.all_orders


def svc(pc, oc):
    return RecommendationService(pc, oc)


# ---------- similar ----------

@pytest.mark.asyncio
async def test_similar_returns_ranked_products():
    target = p(1, "running shoes", "run fast", "sports")
    catalog = [target, p(2, "running socks", "sports", "sports"),
               p(3, "kitchen knife", "cook", "kitchen")]
    s = svc(FakeProductClient(catalog, {1: target}), FakeOrderClient())
    res = await s.similar(1, None, 10, 50)
    assert res.algorithm == "content-based"
    assert res.items and res.items[0].product_id == 2
    assert res.items[0].score > 0


@pytest.mark.asyncio
async def test_similar_unknown_product_returns_empty():
    s = svc(FakeProductClient([], {}), FakeOrderClient())
    res = await s.similar(999, None, 10, 50)
    assert res.items == []


@pytest.mark.asyncio
async def test_similar_dependency_failure_propagates():
    s = svc(FakeProductClient(fail=True), FakeOrderClient())
    with pytest.raises(DependencyError):
        await s.similar(1, None, 10, 50)


# ---------- personalized ----------

@pytest.mark.asyncio
async def test_personalized_uses_jwt_identity_not_client_input():
    orders = [OrderRecord(id="o1", status="DELIVERED",
                          items=((1, 1),))]
    oc = FakeOrderClient(mine=orders)
    target = p(1, "espresso machine", "coffee", "appliances")
    catalog = [target, p(2, "coffee grinder", "coffee accessory", "appliances")]
    s = svc(FakeProductClient(catalog, {1: target}), oc)
    await s.personalized("user-jwt-token", "user@x.com", None, 10, 50, 25)
    # order client received exactly the forwarded token — identity is
    # whatever the JWT proves; no user-supplied id was involved.
    assert oc.tokens_seen == ["user-jwt-token"]


@pytest.mark.asyncio
async def test_personalized_cold_start_falls_back():
    catalog = [p(1, "a", stock=5), p(2, "b", stock=50)]
    s = svc(FakeProductClient(catalog, {}), FakeOrderClient(mine=[]))
    res = await s.personalized("t", "u@x.com", None, 10, 50, 25)
    assert res.algorithm == "popularity-fallback"
    assert res.items[0].product_id == 2  # higher stock proxy


@pytest.mark.asyncio
async def test_personalized_with_history_scores_content():
    bought = p(1, "espresso machine", "coffee brewer", "appliances")
    catalog = [bought, p(2, "coffee grinder", "coffee accessory", "appliances"),
               p(3, "toothbrush", "dental", "bath")]
    orders = [OrderRecord(id="o1", status="DELIVERED", items=((1, 2),))]
    s = svc(FakeProductClient(catalog, {1: bought}),
            FakeOrderClient(mine=orders))
    res = await s.personalized("t", "u@x.com", None, 10, 50, 25)
    assert res.algorithm == "hybrid-content"
    assert res.scope == "user"
    assert res.items[0].product_id == 2
    assert all(i.product_id != 1 for i in res.items)  # exclude purchased


# ---------- trending ----------

@pytest.mark.asyncio
async def test_trending_admin_gets_global_scope():
    orders = [OrderRecord(id="o1", status="DELIVERED", items=((1, 5), (2, 1)))]
    catalog = [p(1, "a"), p(2, "b")]
    s = svc(FakeProductClient(catalog, {}),
            FakeOrderClient(all_orders=orders))
    res = await s.trending("admin-token", None, 10, 50)
    assert res.scope == "global"
    assert res.items[0].product_id == 1


@pytest.mark.asyncio
async def test_trending_customer_falls_back_to_user_scope():
    orders = [OrderRecord(id="o1", status="DELIVERED", items=((1, 3),))]
    s = svc(FakeProductClient([p(1)], {}),
            FakeOrderClient(mine=orders, all_forbidden=True))
    res = await s.trending("user-token", None, 10, 50)
    assert res.scope == "user"


@pytest.mark.asyncio
async def test_trending_no_data_uses_fallback():
    s = svc(FakeProductClient([p(1, stock=9)], {}),
            FakeOrderClient(all_orders=[], all_forbidden=False))
    res = await s.trending("t", None, 10, 50)
    assert res.algorithm == "popularity-fallback"


# ---------- frequently bought together ----------

@pytest.mark.asyncio
async def test_fbt_returns_co_purchased_items():
    orders = [
        OrderRecord(id="o1", status="DELIVERED", items=((1, 1), (2, 1))),
        OrderRecord(id="o2", status="DELIVERED", items=((1, 1), (2, 1), (3, 1))),
        OrderRecord(id="o3", status="CANCELLED", items=((1, 1), (3, 9))),
    ]
    catalog = [p(1), p(2), p(3)]
    s = svc(FakeProductClient(catalog, {1: p(1)}),
            FakeOrderClient(all_orders=orders))
    res = await s.frequently_bought_together(1, "t", None, 10, 50)
    assert res.algorithm == "co-occurrence"
    ids = [i.product_id for i in res.items]
    assert 1 not in ids
    assert ids[0] == 2  # co-occurs in both counted orders


@pytest.mark.asyncio
async def test_fbt_no_evidence_falls_back_to_similar():
    target = p(1, "running shoes", "run", "sports")
    catalog = [target, p(2, "running socks", "sports", "sports")]
    s = svc(FakeProductClient(catalog, {1: target}),
            FakeOrderClient(all_orders=[]))
    res = await s.frequently_bought_together(1, "t", None, 10, 50)
    assert res.algorithm == "content-based-fallback"
    assert res.items[0].product_id == 2


@pytest.mark.asyncio
async def test_fbt_unknown_product_returns_empty():
    s = svc(FakeProductClient([], {}), FakeOrderClient())
    res = await s.frequently_bought_together(999, "t", None, 10, 50)
    assert res.items == []


# ---------- limits & failures ----------

@pytest.mark.asyncio
async def test_limit_is_clamped():
    catalog = [p(i, f"item {i}") for i in range(1, 30)]
    orders = [OrderRecord(id="o", status="DELIVERED",
                          items=tuple((i, 1) for i in range(1, 30)))]
    s = svc(FakeProductClient(catalog, {}), FakeOrderClient(all_orders=orders))
    res = await s.trending("t", 500, 10, 50)
    assert len(res.items) <= 50


@pytest.mark.asyncio
async def test_order_service_failure_propagates():
    s = svc(FakeProductClient([p(1)], {}), FakeOrderClient(fail=True))
    with pytest.raises(DependencyError):
        await s.trending("t", None, 10, 50)
