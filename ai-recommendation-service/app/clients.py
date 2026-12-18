"""Downstream HTTP clients for product-service and order-service.

Product Service is the catalog source of truth; Order Service owns order
data. Both are called over their public REST APIs — we never touch
their databases. The user's JWT is forwarded to order-service so
ownership/admin checks happen there, not here.
"""

import time
from dataclasses import dataclass

import httpx

from app.config import settings
from app.engine import OrderRecord, ProductInfo


class DependencyError(Exception):
    """A downstream service is unreachable or returned an error."""


@dataclass
class _CacheEntry:
    fetched_at: float
    value: object


class _TTLCache:
    def __init__(self, ttl: float):
        self.ttl = ttl
        self._entries: dict[str, _CacheEntry] = {}

    def get(self, key: str):
        e = self._entries.get(key)
        if e is not None and (time.monotonic() - e.fetched_at) < self.ttl:
            return e.value
        return None

    def put(self, key: str, value) -> None:
        self._entries[key] = _CacheEntry(time.monotonic(), value)


class ProductClient:
    """Reads the product catalog from product-service (public endpoints)."""

    def __init__(self, client: httpx.AsyncClient | None = None):
        self._client = client or httpx.AsyncClient(
            base_url=settings.product_service_url,
            timeout=settings.http_timeout_seconds,
        )
        self._owns_client = client is None
        self._catalog_cache = _TTLCache(settings.catalog_cache_ttl_seconds)

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    @staticmethod
    def _to_info(raw: dict) -> ProductInfo:
        return ProductInfo(
            id=raw["id"],
            name=raw.get("name"),
            description=raw.get("description"),
            price=float(raw["price"]) if raw.get("price") is not None else None,
            category=raw.get("category"),
            stock_quantity=raw.get("stockQuantity"),
        )

    async def fetch_catalog(self) -> list[ProductInfo]:
        """All products, paged. Cached briefly — the catalog changes slowly
        relative to recommendation request rates."""
        cached = self._catalog_cache.get("catalog")
        if cached is not None:
            return cached

        products: list[ProductInfo] = []
        page = 0
        try:
            while page < settings.max_catalog_pages:
                res = await self._client.get(
                    "/api/products",
                    params={"page": page, "size": settings.product_page_size,
                            "sort": "id,asc"},
                )
                res.raise_for_status()
                data = res.json()
                content = data.get("content") or []
                for raw in content:
                    try:
                        products.append(self._to_info(raw))
                    except (KeyError, TypeError, ValueError):
                        continue  # skip malformed rows defensively
                total_pages = data.get("totalPages") or 0
                page += 1
                if page >= total_pages or not content:
                    break
        except (httpx.HTTPError, ValueError) as exc:
            raise DependencyError(f"Product Service unavailable: {exc}") from exc

        self._catalog_cache.put("catalog", products)
        return products

    async def get_product(self, product_id: int) -> ProductInfo | None:
        try:
            res = await self._client.get(f"/api/products/{product_id}")
            if res.status_code == 404:
                return None
            res.raise_for_status()
            return self._to_info(res.json())
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            raise DependencyError(f"Product Service unavailable: {exc}") from exc


class OrderClient:
    """Reads order data from order-service.

    The caller's JWT is forwarded verbatim — order-service validates it and
    enforces ownership (my-orders) or the ADMIN gate (all-orders). We never
    send a user id; identity is whatever the token proves.
    """

    def __init__(self, client: httpx.AsyncClient | None = None):
        self._client = client or httpx.AsyncClient(
            base_url=settings.order_service_url,
            timeout=settings.http_timeout_seconds,
        )
        self._owns_client = client is None
        self._orders_cache = _TTLCache(settings.order_cache_ttl_seconds)

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    @staticmethod
    def _auth(token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    @staticmethod
    def _to_record(raw: dict) -> OrderRecord:
        items = tuple(
            (it["productId"], it.get("quantity") or 1)
            for it in (raw.get("items") or [])
            if it.get("productId") is not None
        )
        return OrderRecord(id=str(raw.get("id", "")), status=raw.get("status"), items=items)

    async def get_my_orders(self, token: str) -> list[OrderRecord]:
        cache_key = f"mine:{token[-16:]}"  # key on token tail, never log it
        cached = self._orders_cache.get(cache_key)
        if cached is not None:
            return cached
        try:
            res = await self._client.get("/api/orders/my-orders", headers=self._auth(token))
            res.raise_for_status()
            orders = [self._to_record(o) for o in res.json()]
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise DependencyError(f"Order Service unavailable: {exc}") from exc
        self._orders_cache.put(cache_key, orders)
        return orders

    async def get_all_orders_first_page(self, token: str) -> list[OrderRecord] | None:
        """First page of ALL orders — only works for ADMIN callers.
        Returns None on 403 (caller is not admin) so callers can fall back
        to user-scoped stats."""
        cache_key = "all:first"
        cached = self._orders_cache.get(cache_key)
        if cached is not None:
            return cached
        try:
            res = await self._client.get(
                "/api/orders",
                params={"page": 0, "size": settings.product_page_size,
                        "sort": "createdAt,desc"},
                headers=self._auth(token),
            )
            if res.status_code == 403:
                return None
            res.raise_for_status()
            data = res.json()
            orders = [self._to_record(o) for o in (data.get("content") or [])]
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise DependencyError(f"Order Service unavailable: {exc}") from exc
        self._orders_cache.put(cache_key, orders)
        return orders
