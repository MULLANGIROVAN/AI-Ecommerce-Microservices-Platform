"""Orchestrates recommendation requests: fetch data via clients, score
with the pure engine, shape the response. No persistence — everything is
computed per request (with short TTL caches in the clients)."""

import logging

from app import engine
from app.clients import DependencyError, OrderClient, ProductClient
from app.engine import OrderRecord, ProductInfo, PurchasedItem
from app.schemas import RecommendationItem, RecommendationList

logger = logging.getLogger(__name__)


class RecommendationService:
    def __init__(self, product_client: ProductClient, order_client: OrderClient):
        self.products = product_client
        self.orders = order_client

    # ---------- helpers ----------

    @staticmethod
    def _to_item(p: ProductInfo, score: float, reason: str) -> RecommendationItem:
        return RecommendationItem(
            product_id=p.id, name=p.name, category=p.category,
            price=p.price, score=round(score, 4), reason=reason,
        )

    @staticmethod
    def _limit(limit: int | None, default: int, maximum: int) -> int:
        if limit is None:
            return default
        return max(1, min(limit, maximum))

    async def _orders_for_stats(self, token: str) -> tuple[list[OrderRecord], str]:
        """Best available order window: global (ADMIN) else the caller's
        own orders. Returns (orders, scope)."""
        global_orders = await self.orders.get_all_orders_first_page(token)
        if global_orders is not None:
            return global_orders, "global"
        return await self.orders.get_my_orders(token), "user"

    # ---------- endpoints' logic ----------

    async def similar(self, product_id: int, limit: int | None,
                      default: int, maximum: int) -> RecommendationList:
        target = await self.products.get_product(product_id)
        if target is None:
            return RecommendationList(algorithm="content-based", items=[])
        catalog = await self.products.fetch_catalog()
        lim = self._limit(limit, default, maximum)
        ranked = engine.rank_similar(target, catalog, lim)
        return RecommendationList(
            algorithm="content-based",
            items=[self._to_item(p, s, r) for p, s, r in ranked],
        )

    async def personalized(self, token: str, email: str,
                           limit: int | None, default: int,
                           maximum: int, max_profile_fetches: int
                           ) -> RecommendationList:
        orders = await self.orders.get_my_orders(token)
        # Unique purchased product ids, preserving first-seen order.
        purchased_ids: list[int] = []
        seen: set[int] = set()
        for o in orders:
            for pid, qty in o.items:
                if pid not in seen:
                    seen.add(pid)
                    purchased_ids.append(pid)

        catalog = await self.products.fetch_catalog()
        lim = self._limit(limit, default, maximum)

        if not purchased_ids:
            # Cold start: no history — popularity fallback.
            fb = engine.trending_fallback(catalog, lim)
            return RecommendationList(
                algorithm="popularity-fallback",
                scope="catalog",
                items=[self._to_item(p, s, r) for p, s, r in fb],
            )

        # Hydrate purchased products (bounded) so similarity uses
        # category + description, not just the order-item name.
        purchased: list[PurchasedItem] = []
        quantities: dict[int, int] = {}
        for o in orders:
            for pid, qty in o.items:
                quantities[pid] = quantities.get(pid, 0) + max(qty or 1, 1)
        for pid in purchased_ids[:max_profile_fetches]:
            prod = await self.products.get_product(pid)
            purchased.append(PurchasedItem(
                product_id=pid, name=prod.name if prod else None,
                quantity=quantities.get(pid, 1), product=prod))

        ranked = engine.rank_personalized(catalog, purchased, lim)
        if not ranked:
            fb = engine.trending_fallback(catalog, lim)
            return RecommendationList(
                algorithm="popularity-fallback",
                scope="catalog",
                items=[self._to_item(p, s, r) for p, s, r in fb],
            )
        return RecommendationList(
            algorithm="hybrid-content",
            scope="user",
            items=[self._to_item(p, s, r) for p, s, r in ranked],
        )

    async def trending(self, token: str, limit: int | None,
                       default: int, maximum: int) -> RecommendationList:
        catalog = await self.products.fetch_catalog()
        orders, scope = await self._orders_for_stats(token)
        lim = self._limit(limit, default, maximum)
        ranked = engine.rank_trending(catalog, orders, lim)
        if not ranked:
            ranked = engine.trending_fallback(catalog, lim)
            return RecommendationList(
                algorithm="popularity-fallback",
                scope=scope,
                items=[self._to_item(p, s, r) for p, s, r in ranked],
            )
        return RecommendationList(
            algorithm="popularity-orders",
            scope=scope,
            items=[self._to_item(p, s, r) for p, s, r in ranked],
        )

    async def frequently_bought_together(self, product_id: int, token: str,
                                         limit: int | None, default: int,
                                         maximum: int) -> RecommendationList:
        target = await self.products.get_product(product_id)
        if target is None:
            return RecommendationList(algorithm="co-occurrence", items=[])
        catalog = await self.products.fetch_catalog()
        orders, scope = await self._orders_for_stats(token)
        lim = self._limit(limit, default, maximum)
        ranked = engine.rank_frequently_bought_together(
            orders, product_id, catalog, lim)
        if not ranked:
            # No co-purchase evidence — content-based fallback.
            ranked = engine.rank_similar(target, catalog, lim)
            return RecommendationList(
                algorithm="content-based-fallback",
                scope=scope,
                items=[self._to_item(p, s, r) for p, s, r in ranked],
            )
        return RecommendationList(
            algorithm="co-occurrence",
            scope=scope,
            items=[self._to_item(p, s, r) for p, s, r in ranked],
        )
