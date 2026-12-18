-- Baseline schema for order-service (previously managed by Hibernate ddl-auto=update).
-- Existing databases are baselined at version 1 (spring.flyway.baseline-on-migrate)
-- so this migration only runs on fresh installs.
CREATE TABLE orders (
    id UUID PRIMARY KEY,
    user_email VARCHAR(255) NOT NULL,
    status VARCHAR(30) NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL,
    idempotency_key VARCHAR(255),
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL
);

-- Nullable unique: Postgres allows multiple NULLs, matching the previous
-- Hibernate-managed constraint (idempotency key is optional).
CREATE UNIQUE INDEX idx_orders_idempotency_key ON orders (idempotency_key);
CREATE INDEX idx_orders_user_email ON orders (user_email);

CREATE TABLE order_items (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT NOT NULL,
    product_name VARCHAR(150) NOT NULL,
    unit_price NUMERIC(12,2) NOT NULL,
    quantity INTEGER NOT NULL,
    subtotal NUMERIC(12,2) NOT NULL,
    stock_released BOOLEAN NOT NULL DEFAULT FALSE,
    order_id UUID NOT NULL,
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id)
);

CREATE INDEX idx_order_items_order_id ON order_items (order_id);
