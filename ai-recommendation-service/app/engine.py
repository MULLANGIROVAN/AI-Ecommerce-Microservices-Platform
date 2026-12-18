"""Pure, explainable recommendation algorithms.

No ML is claimed or used — every score is a deterministic function of
product text/category and order co-occurrence, documented per function.
The module is deliberately side-effect free so a trained model or
embedding retriever can replace individual scorers later.
"""

import math
import re
from collections import Counter
from dataclasses import dataclass, field

_TOKEN_RE = re.compile(r"[a-z0-9]+")

# Very small stopword list — enough to keep category words dominant.
_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "for", "with", "in", "on",
    "to", "is", "are", "by", "at", "from", "this", "that", "it",
}

# Order statuses that represent a real purchase for stats purposes.
# CANCELLED / PAYMENT_FAILED / PENDING / PAYMENT_PENDING are excluded —
# items in unpaid or abandoned orders are not evidence of demand.
COUNTED_ORDER_STATUSES = {"CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"}


@dataclass(frozen=True)
class ProductInfo:
    id: int
    name: str | None = None
    description: str | None = None
    price: float | None = None
    category: str | None = None
    stock_quantity: int | None = None


@dataclass(frozen=True)
class PurchasedItem:
    """One line item observed in a user's order history."""
    product_id: int
    name: str | None = None
    quantity: int = 1
    product: ProductInfo | None = None  # hydrated catalog doc, if fetched


@dataclass(frozen=True)
class OrderRecord:
    id: str
    status: str | None = None
    items: tuple = field(default_factory=tuple)  # of (product_id, quantity)


def tokenize(text: str | None) -> set[str]:
    if not text:
        return set()
    return {
        t for t in _TOKEN_RE.findall(text.lower())
        if len(t) > 1 and t not in _STOPWORDS
    }


def product_tokens(p: ProductInfo) -> set[str]:
    return tokenize(p.name) | tokenize(p.description)


def _jaccard(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def content_similarity(a: ProductInfo, b: ProductInfo) -> float:
    """Content-based score in [0,1]:
    0.75 * token Jaccard(name+description) + 0.25 * same-category bonus."""
    score = 0.75 * _jaccard(product_tokens(a), product_tokens(b))
    if a.category and b.category and a.category.strip().lower() == b.category.strip().lower():
        score += 0.25
    return min(score, 1.0)


def rank_similar(target: ProductInfo, catalog: list[ProductInfo],
                 limit: int) -> list[tuple[ProductInfo, float, str]]:
    """Content-based 'similar products': score every catalog item against
    the target, exclude the target itself, keep score > 0."""
    scored = []
    for p in catalog:
        if p.id == target.id:
            continue
        s = content_similarity(target, p)
        if s > 0:
            scored.append((p, s, "similar-content"))
    scored.sort(key=lambda t: (-t[1], t[0].id))
    return scored[:limit]


def rank_personalized(catalog: list[ProductInfo],
                      purchased: list[PurchasedItem],
                      limit: int) -> list[tuple[ProductInfo, float, str]]:
    """Hybrid personalized score:
    - exclude already-purchased products,
    - score = max content similarity to any purchased item
      (uses the hydrated product doc when available, else name tokens),
    - quantity of past purchases acts as a mild weight (sqrt, capped)."""
    purchased_ids = {p.product_id for p in purchased}
    # Representative doc per purchased product for similarity.
    reps: list[tuple[set[str], str | None, float]] = []
    for p in purchased:
        if p.product is not None:
            reps.append((product_tokens(p.product), p.product.category,
                         min(math.sqrt(max(p.quantity, 1)), 3.0)))
        else:
            reps.append((tokenize(p.name), None, 1.0))
    if not reps:
        return []

    scored = []
    for prod in catalog:
        if prod.id in purchased_ids:
            continue
        best = 0.0
        ptoks = product_tokens(prod)
        for rtoks, rcat, weight in reps:
            s = 0.75 * _jaccard(ptoks, rtoks)
            if rcat and prod.category and rcat.strip().lower() == prod.category.strip().lower():
                s += 0.25
            # Quantity weight is a ranking signal, not a probability —
            # cap the final score at 1.0 so consumers can rely on the range.
            best = max(best, min(min(s, 1.0) * weight, 1.0))
        if best > 0:
            scored.append((prod, best, "personalized-content"))
    scored.sort(key=lambda t: (-t[1], t[0].id))
    return scored[:limit]


def order_product_counts(orders: list[OrderRecord]) -> Counter:
    """Quantity-weighted purchase counts across counted-status orders."""
    counts: Counter = Counter()
    for o in orders:
        if (o.status or "").upper() not in COUNTED_ORDER_STATUSES:
            continue
        for pid, qty in o.items:
            counts[pid] += max(qty or 1, 1)
    return counts


def rank_trending(catalog: list[ProductInfo], orders: list[OrderRecord],
                  limit: int) -> list[tuple[ProductInfo, float, str]]:
    """Popularity = quantity-weighted order-item frequency, normalized to
    [0,1] by the top item. Score is relative within the observed window —
    see README for limitations (only orders visible to this caller are
    counted unless the caller is ADMIN)."""
    counts = order_product_counts(orders)
    if not counts:
        return []
    by_id = {p.id: p for p in catalog}
    top = max(counts.values())
    scored = []
    for pid, c in counts.items():
        prod = by_id.get(pid)
        if prod is not None:
            scored.append((prod, c / top, "trending-orders"))
    scored.sort(key=lambda t: (-t[1], t[0].id))
    return scored[:limit]


def trending_fallback(catalog: list[ProductInfo], limit: int
                      ) -> list[tuple[ProductInfo, float, str]]:
    """Cold-start fallback for trending: highest stock first. This is a
    placeholder proxy, NOT measured popularity — documented limitation."""
    ordered = sorted(
        catalog,
        key=lambda p: (-(p.stock_quantity or 0), p.id),
    )
    if not ordered:
        return []
    top_stock = ordered[0].stock_quantity or 0
    denom = top_stock if top_stock > 0 else 1
    return [
        (p, (p.stock_quantity or 0) / denom, "fallback-stock-proxy")
        for p in ordered[:limit]
    ]


def rank_frequently_bought_together(orders: list[OrderRecord],
                                    target_id: int,
                                    catalog: list[ProductInfo],
                                    limit: int
                                    ) -> list[tuple[ProductInfo, float, str]]:
    """Item co-occurrence: for every counted-status order containing
    target_id, count how often each other product appears alongside it.
    Score = co-occurrence count / orders containing the target."""
    by_id = {p.id: p for p in catalog}
    target_orders = 0
    co: Counter = Counter()
    for o in orders:
        if (o.status or "").upper() not in COUNTED_ORDER_STATUSES:
            continue
        ids = {pid for pid, _ in o.items}
        if target_id not in ids:
            continue
        target_orders += 1
        for pid, qty in o.items:
            if pid != target_id:
                co[pid] += max(qty or 1, 1)
    if target_orders == 0:
        return []
    scored = []
    for pid, c in co.items():
        prod = by_id.get(pid)
        if prod is not None:
            scored.append((prod, c / target_orders, "co-purchase"))
    scored.sort(key=lambda t: (-t[1], t[0].id))
    return scored[:limit]
