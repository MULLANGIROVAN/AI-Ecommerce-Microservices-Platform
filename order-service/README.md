# order-service

Order lifecycle microservice — Java, Spring Boot, Spring Data JPA,
PostgreSQL. Port **8084**, database `ecommerce_order`.

## Responsibilities

- Order creation with server-side price calculation (prices are fetched
  from Product Service — never trusted from the client)
- Atomic stock reservation via Product Service
- Order status state machine with controlled transitions
- Order cancellation with stock release
- USER sees only own orders; ADMIN gets cross-user access and status control

## API (all require `Authorization: Bearer <JWT>`)

| Method | Path                      | Access  | Description                        |
|--------|---------------------------|---------|------------------------------------|
| POST   | /api/orders               | USER+   | Create order (201)                |
| GET    | /api/orders/my-orders     | USER    | Own orders                        |
| GET    | /api/orders/{id}          | owner/ADMIN | Order detail with items        |
| GET    | /api/orders               | ADMIN   | Paginated list of all orders      |
| PATCH  | /api/orders/{id}/status   | ADMIN   | Transition status                 |
| PATCH  | /api/orders/{id}/cancel   | owner/ADMIN | Cancel + release stock (204)  |

`POST /api/orders` accepts an optional `Idempotency-Key` header —
retries with the same key return the original order instead of
duplicating it.

### Example

```json
POST /api/orders
{ "items": [ { "productId": 1, "quantity": 2 }, { "productId": 3, "quantity": 1 } ] }
```

Response `201`:

```json
{
  "id": "uuid",
  "userEmail": "demo@example.com",
  "status": "PENDING",
  "totalAmount": 199.98,
  "items": [
    { "productId": 1, "productName": "...", "unitPrice": 49.99, "quantity": 2, "subtotal": 99.98 }
  ],
  "createdAt": "...", "updatedAt": "..."
}
```

## Status transitions

```
PENDING → PAYMENT_PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED
PENDING → CANCELLED
PAYMENT_PENDING → PAYMENT_FAILED | CANCELLED
```

## Setup

```powershell
./mvnw.cmd spring-boot:run   # needs .env (see .env.example), port 8084
./mvnw.cmd test
```

## Notes

- Talks to Product Service directly via Eureka (`lb://PRODUCT-SERVICE`)
  with `@LoadBalanced RestTemplate`; forwards the customer JWT for
  stock reserve/release calls.
- Distributed-transaction note: order + stock reservation span two
  services, so creation uses compensation (release reserved stock on
  failure). Kafka + Saga is the planned upgrade path.
