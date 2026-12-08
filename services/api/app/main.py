from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.admin import router as admin_router
from app.api.v1.admin_ops import router as admin_ops_router
from app.api.v1.auth import get_me, router as auth_router
from app.api.v1.bil_fin_spn import router as bil_fin_spn_router
from app.api.v1.coach import router as coach_router
from app.api.v1.com_prv_off import router as com_prv_off_router
from app.api.v1.evt_res import router as evt_res_router
from app.api.v1.health import router as health_router
from app.api.v1.ops_extra import router as ops_extra_router
from app.api.v1.org_mem import router as org_mem_router
from app.api.v1.public import router as public_router
from app.api.v1.registration import router as registration_router
from app.api.v1.safe_lea import router as safe_lea_router
from app.api.v1.student import router as student_router
from app.api.v1.superadmin import router as superadmin_router
from app.core.config import get_settings
from app.core.rate_limit import rate_limiter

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


@app.middleware("http")
async def apply_rate_limits_and_security_headers(request: Request, call_next):
    current_settings = get_settings()
    if current_settings.rate_limit_enabled:
        path = request.url.path
        client_ip = request.client.host if request.client else "unknown"
        limit = 0
        bucket = None
        if path in {"/api/v1/auth/login", "/api/v1/auth/google/login"}:
            limit = 25
            bucket = f"auth:{client_ip}"
        elif path.startswith("/api/v1/webhooks/"):
            limit = 120
            bucket = f"webhook:{client_ip}"
        if bucket and limit > 0:
            allowed, retry_after = rate_limiter.check(bucket, limit=limit, window_seconds=60)
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": {
                            "code": "RATE_LIMITED",
                            "message": "Too many requests. Please try again shortly.",
                        }
                    },
                    headers={
                        "Retry-After": str(retry_after),
                        "X-Content-Type-Options": "nosniff",
                    },
                )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=()")
    return response

app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(admin_ops_router, prefix="/api/v1")
app.include_router(coach_router, prefix="/api/v1")
app.include_router(registration_router, prefix="/api/v1")
app.include_router(student_router, prefix="/api/v1")
app.include_router(public_router, prefix="/api/v1")
app.include_router(superadmin_router, prefix="/api/v1")
app.include_router(org_mem_router, prefix="/api/v1")
app.include_router(safe_lea_router, prefix="/api/v1")
app.include_router(evt_res_router, prefix="/api/v1")
app.include_router(bil_fin_spn_router, prefix="/api/v1")
app.include_router(com_prv_off_router, prefix="/api/v1")
app.include_router(ops_extra_router, prefix="/api/v1")
app.add_api_route("/api/v1/me", get_me, methods=["GET"], tags=["auth"])
