-- Baseline schema for product-service (previously managed by Hibernate ddl-auto=update).
-- Existing databases are baselined at version 1 (spring.flyway.baseline-on-migrate)
-- so this migration only runs on fresh installs.
CREATE TABLE products (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    price NUMERIC(12,2) NOT NULL,
    stock_quantity INTEGER NOT NULL,
    category VARCHAR(255) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    image_url VARCHAR(1000)
);
