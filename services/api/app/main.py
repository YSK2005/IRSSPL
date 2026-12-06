from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.admin import router as admin_router
from app.api.v1.admin_ops import router as admin_ops_router
from app.api.v1.auth import get_me, router as auth_router
from app.api.v1.coach import router as coach_router
from app.api.v1.health import router as health_router
from app.api.v1.public import router as public_router
from app.api.v1.registration import router as registration_router
from app.api.v1.student import router as student_router
from app.api.v1.superadmin import router as superadmin_router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title=settings.api_title,
    version=settings.api_version,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(admin_ops_router, prefix="/api/v1")
app.include_router(coach_router, prefix="/api/v1")
app.include_router(registration_router, prefix="/api/v1")
app.include_router(student_router, prefix="/api/v1")
app.include_router(public_router, prefix="/api/v1")
app.include_router(superadmin_router, prefix="/api/v1")
app.add_api_route("/api/v1/me", get_me, methods=["GET"], tags=["auth"])
