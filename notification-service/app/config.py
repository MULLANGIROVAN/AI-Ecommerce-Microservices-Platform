from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    port: int = 8086
    database_url: str = "postgresql://postgres:password@localhost:5432/ecommerce_notification"

    # Same secret auth-service signs JWTs with (HS256/384/512).
    jwt_secret: str = "change-me"

    # Service-to-service token (same value as INTERNAL_SERVICE_TOKEN in
    # order-service / payment-service .env files).
    internal_service_token: str = "change-me"

    # Email provider: "console" (dev, logs only) or "smtp".
    email_provider: str = "console"
    smtp_host: str = "localhost"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    smtp_timeout_seconds: float = 10.0
    email_from: str = "no-reply@ecommerce.local"
    email_from_name: str = "AI E-Commerce"

    # Retry policy for failed sends.
    max_retry_count: int = 3
    retry_interval_seconds: int = 60
    # A row stuck in PROCESSING longer than this is assumed crashed mid-send
    # and reclaimed back to FAILED by the worker.
    processing_timeout_seconds: int = 300

    # Eureka registration.
    eureka_host: str = "localhost"
    eureka_port: int = 8761
    eureka_instance_host: str = "localhost"
    eureka_instance_ip: str = "127.0.0.1"


settings = Settings()
