# IRSSPL System Architecture

- **Detailed Blueprint**: See [ARCHITECTURE-BLUEPRINT.md](./ARCHITECTURE-BLUEPRINT.md).
- **Runtime Components**:
  - **Frontend Monorepo (`apps/*`, `packages/shared`, `packages/ui`)**: Next.js 16 (App Router) + React 19 + TypeScript. Production Docker builds (`apps/Dockerfile.web` + `docker-compose.prod.yml`) forward all `NEXT_PUBLIC_*` environment build arguments across all 5 web targets.
  - **Central FastAPI API (`services/api/app`)**:
    - 15 versioned API router modules mounted under `/api/v1` in `app/main.py`.
    - Middleware applies security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) and sliding-window rate limiting (`app/core/rate_limit.py`) supporting distributed Redis sorted sets with thread-safe in-memory fallback.
    - Object storage abstraction (`app/services/object_storage.py`) routing binary file payloads to S3 (`boto3`) when configured or durable Docker volume paths (`/app/_object_store`, `/app/.local_uploads`).
  - **Background Outbox Worker (`services/worker/worker.py`)**: Atomically claims `PENDING` `OutboxEvent` rows (`FOR UPDATE SKIP LOCKED` on PostgreSQL), dispatches SMTP/sandbox notifications, retries up to 5 attempts, and emits Redis notifications (`irsspl:outbox:sent`).


---

## 2026-12-15 — Updated 4-Admin Architecture & Task Routing

- **Single Common Admin Portal (`/admin`)** with permission-driven navigation across 4 configurable responsibility groups:
  - **Admin 1**: Academy & Membership
  - **Admin 2**: Competition & League
  - **Admin 3**: Finance & Accounting
  - **Admin 4**: Business, Support & Compliance
- **Central Governance (`/superadmin`)**: Exclusive pricing & fee version management (`DRAFT`/`SCHEDULED`/`ACTIVE`/`ARCHIVED`), responsibility group assignment, task routing overrides (`GET/PUT /api/v1/admin/task-routing-rules`), and immediate session revocation.
