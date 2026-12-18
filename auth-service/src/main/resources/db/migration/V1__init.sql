-- Baseline schema for auth-service (previously managed by Hibernate ddl-auto=update).
-- Existing databases are baselined at version 1 (spring.flyway.baseline-on-migrate)
-- so this migration only runs on fresh installs.
CREATE TABLE auth_users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(255) NOT NULL,
    CONSTRAINT uk_auth_users_email UNIQUE (email)
);
