# AI Recommendation Service

Final microservice (10/10) of the AI-powered e-commerce platform.
Python 3.13 · FastAPI · port **8088** · Eureka app `AI-RECOMMENDATION-SERVICE`.

Explainable, deterministic recommendation algorithms — **no ML model is
used or claimed**. Every score is a documented function of product
text/category and order co-occurrence, computed on the fly per request.

## Architecture

```
app/
├── config.py            env-driven settings (pydantic-settings)
├── security.py          JWT verify — HS256/384/512, requires exp+sub,
│                        identity from `sub` claim only
├── eureka.py            Eureka REST/XML client (register/heartbeat/deregister)
├── clients.py           ProductClient + OrderClient (httpx, timeouts, TTL caches)
├── engine.py            pure scoring algorithms (no I/O — fully unit-testable)
├── services/recommendations.py   orchestration layer
└── routers/recommendations.py    HTTP endpoints
```

**No database.** Recommendations are computed per request from live
product catalog + order data; only short-lived in-memory TTL caches are
used (`CATALOG_CACHE_TTL_SECONDS`, `ORDER_CACHE_TTL_SECONDS`). Nothing
recommendation-specific needs to persist.

## Data sources (verified contracts)

| Source | Endpoint | Auth |
|---|---|---|
| Product catalog | `GET {PRODUCT_SERVICE_URL}/api/products?page&size=100` | public (`permitAll`) |
| Single product | `GET /api/products/{id}` | public |
| My orders | `GET {ORDER_SERVICE_URL}/api/orders/my-orders` | caller's JWT forwarded |
| All orders (page 0) | `GET /api/orders?page=0&size=100` | ADMIN only — 403 → fallback |

The user's Bearer token is forwarded verbatim to order-service, so
ownership (`my-orders`) and the admin gate (`/api/orders`) are enforced
**there** — this service never receives or trusts a user-supplied id.

## Endpoints (all require `Authorization: Bearer <JWT>` except health)

| Endpoint | Algorithm | Notes |
|---|---|---|
| `GET /api/recommendations/personalized?limit=` | hybrid content-based | user's order history → purchased-product similarity; cold start → popularity fallback |
| `GET /api/recommendations/similar/{productId}?limit=` | content-based | token Jaccard + category bonus vs whole catalog |
| `GET /api/recommendations/trending?limit=` | popularity | quantity-weighted order-item counts; `scope` field says `global` (admin) or `user` |
| `GET /api/recommendations/frequently-bought-together/{productId}?limit=` | item co-occurrence | within-order co-purchase counts; falls back to similar-products when no evidence |
| `GET /api/recommendations/health` | — | public, `{"status":"UP"}` |

Response shape:

```json
{
  "algorithm": "co-occurrence",
  "scope": "global",
  "items": [{"product_id": 7, "name": "...", "category": "...",
             "price": 19.99, "score": 0.75, "reason": "co-purchase"}]
}
```

`limit` defaults to `DEFAULT_LIMIT` (10), max `MAX_LIMIT` (50);
out-of-range → 422. Downstream failures → 503 with the uniform
`{status,error,message}` shape.

## Algorithms (explainable)

- **Content similarity** = `0.75 * Jaccard(name+description tokens)`
  `+ 0.25 * same-category`. Tokens are lowercase alphanumeric, stopwords
  removed.
- **Personalized** = max content similarity to any purchased item
  (quantity-weighted via `sqrt(qty)` capped at 3). Purchased products are
  excluded from results. Up to `MAX_PROFILE_FETCHES` purchased docs are
  hydrated for category/description.
- **Trending** = quantity-weighted order-item frequency normalized to
  the top item (`count/top`). Only orders in `COUNTED_ORDER_STATUSES`
  (CONFIRMED/PROCESSING/SHIPPED/DELIVERED) count — cancelled/failed/
  unpaid orders are not demand evidence.
- **FBT** = co-occurrence count ÷ orders containing the target.
- **Cold-start fallbacks** are labeled in `algorithm`/`reason`
  (`popularity-fallback`, `fallback-stock-proxy`,
  `content-based-fallback`).

## Known limitations

- **Trending/FBT scope**: only ADMIN callers get true global stats
  (order-service `/api/orders` is admin-gated). Regular customers get
  stats computed from *their own* orders — response `scope` says which.
  Only the first page (100 orders) of global stats is used.
- **Trending fallback** ranks by `stockQuantity` desc — a placeholder
  proxy, **not** measured popularity.
- **No interaction events** (views/clicks) exist in the platform —
  recommendations use purchase history only.
- Stats are per-request/per-instance (TTL caches); there is no
  cross-instance aggregation. Kafka/event-driven precomputation is the
  planned later phase.
- `similar` requires score > 0 — unrelated products yield an empty list
  rather than noise.

## Setup

```bash
cd ai-recommendation-service
python -m venv .venv && .venv/Scripts/activate   # Windows
pip install -r requirements.txt
cp .env.example .env   # set JWT_SECRET to match auth-service
python -m app          # :8088
```

Eureka registration retries every 10s until the server is up.

## Tests

```bash
pytest tests/ -q    # 43 tests: engine scoring, auth, cold-start,
                    # downstream failures, limits, API contract
```
