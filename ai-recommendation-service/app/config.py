from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    port: int = 8088

    # Same secret auth-service signs JWTs with (HS256/384/512).
    jwt_secret: str = "change-me"

    # Downstream services — direct instance URLs (no gateway hop).
    product_service_url: str = "http://localhost:8082"
    order_service_url: str = "http://localhost:8084"

    http_timeout_seconds: float = 5.0
    product_page_size: int = 100
    # Safety cap on catalog pages fetched per request cycle.
    max_catalog_pages: int = 100
    # Max purchased-product detail lookups for personalized scoring.
    max_profile_fetches: int = 25

    # TTL caches (seconds) — recommendations are computed on the fly;
    # caches only avoid refetching the same catalog/orders per request.
    catalog_cache_ttl_seconds: float = 60.0
    order_cache_ttl_seconds: float = 30.0

    # Recommendation limits.
    default_limit: int = 10
    max_limit: int = 50

    # Gemini-powered customer support chat. The API key stays server-side —
    # the browser only ever talks to this service's /api/support/chat proxy.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta"
    support_history_turns: int = 10
    support_message_max_chars: int = 2000

    # Eureka registration.
    eureka_host: str = "localhost"
    eureka_port: int = 8761
    eureka_instance_host: str = "localhost"
    eureka_instance_ip: str = "127.0.0.1"


settings = Settings()
