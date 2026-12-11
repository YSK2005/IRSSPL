from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.db.session import check_database_connection
from app.services.object_storage import active_storage_backend

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    database: str
    environment: str
    rate_limiter_backend: str = "memory"
    object_storage_backend: str = "local_volume"


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    settings = get_settings()
    db_ok = check_database_connection()
    return HealthResponse(
        status="ok",
        service=settings.api_title,
        version=settings.api_version,
        database="connected" if db_ok else "unavailable",
        environment=settings.environment,
        rate_limiter_backend=rate_limiter.backend_name,
        object_storage_backend=active_storage_backend(),
    )
