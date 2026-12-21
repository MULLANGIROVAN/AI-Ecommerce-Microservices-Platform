-- Creates one database per service (database-per-service logical separation
-- inside a single PostgreSQL container for local development).
CREATE DATABASE ecommerce_product;
CREATE DATABASE ecommerce_user;
CREATE DATABASE ecommerce_order;
CREATE DATABASE ecommerce_payment;
CREATE DATABASE ecommerce_notification;
CREATE DATABASE ecommerce_cart;
