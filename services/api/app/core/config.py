from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    api_title: str = "IRSSPL Central API"
    api_version: str = "0.1.0"
    database_url: str = "postgresql+psycopg://irsspl:irsspl_dev@127.0.0.1:5432/irsspl"
    redis_url: str = "redis://127.0.0.1:6379/0"
    cors_origins: str = (
        "http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002,"
        "http://127.0.0.1:3003,http://127.0.0.1:3004,"
        "http://localhost:3000,http://localhost:3001,http://localhost:3002,"
        "http://localhost:3003,http://localhost:3004,http://localhost:5173"
    )
    secret_key: str = "dev-only-irsspl-secret-key-change-before-staging-32b"
    google_client_id: str = ""
    rate_limit_enabled: bool = True
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@irsspl.in"
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    s3_endpoint_url: str = ""
    s3_bucket: str = ""
    s3_access_key: str = ""
    s3_secret_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
