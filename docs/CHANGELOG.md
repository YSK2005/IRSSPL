# IRSSPL Changelog

## Milestone D — Remaining Portal & Public Sub-Page Closure
- Added branded `render_certificate_pdf` in `services/api/app/services/card_export_service.py` + `GET /api/v1/certificates/me` & `GET /api/v1/certificates/{code}/export?format=pdf` wired into Student Portal (`analytics` tab).
- Added real-time SSE endpoint `GET /api/v1/stream/events` in `com_prv_off.py` and live status indicator in Student overview.
- Added `GET /api/v1/public/coaches` and standalone public `/about`, `/coaches`, and `/contact` pages linked in `PublicRouteShell.tsx`.
- Added `POST /api/v1/admin/tasks/{task_id}/escalate` & `/reassign`, Admin evidence file viewer (`filesApi.listMyFiles`), Super Admin `POST /api/v1/superadmin/retention/run` + live health telemetry + CSV audit export.
- Added `GET /api/v1/coach/students/{code}/emergency-medical` (strict `assert_coach_can_access_athlete`, excludes clinical notes) & `POST /api/v1/coach/batches/{batch_id}/schedule-notice`, mirrored across standalone & unified portals.
- Added `services/api/tests/test_milestone_d_remaining.py`.

## Milestone C — Distributed Infrastructure & Complete Documentation
- Added Redis sliding-window backend + in-memory fallback in `services/api/app/core/rate_limit.py`.
- Added S3 object storage adapter (`services/api/app/services/object_storage.py`) wired into `/api/v1/files/*` and `/api/v1/health`.
- Enhanced `services/worker/worker.py` with PostgreSQL `FOR UPDATE SKIP LOCKED` locking and Redis `irsspl:outbox:sent` notifications.
- Created complete Section 19 documentation suite (`PROJECT_CONTEXT.md`, `PRD.md`, `SRS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API_SPECIFICATION.md`, `PERMISSIONS.md`, `DEVELOPMENT_ROADMAP.md`, `DEVELOPMENT_PROGRESS.md`, `DECISIONS.md`, `OPEN_ISSUES.md`, `CHANGELOG.md`, `TEST_REPORT.md`).
- Added `services/api/tests/test_milestone_c_infra.py`.

## Milestone B — User Flows, Account Security & External Coach Restricted Mode
- Added public `/recover` password recovery flow and `/register/status` application tracker.
- Added `/api/v1/auth/change-password`, `/api/v1/auth/sessions`, `/api/v1/auth/sessions/{id}/revoke`, `/api/v1/auth/mfa/disable`, and `/api/v1/auth/external-coach/login`.
- Implemented External Coach Restricted Mode (`7.17`) across `auth.py`, `deps.py`, `coach_scope.py`, `coach.py`, `evt_res.py`, and Coach Portal UI.
- Added `AccountSecurityPanel`, `SupportTicketPanel`, `PerformanceTrendChart`, Student `overview` KPI dashboard, Coach crash-recoverable multi-athlete stopwatch + CSV export, and Admin permission-filtered navigation.
- Added `services/api/tests/test_milestone_b_flows.py`.

## Milestone A — Security & Functional Hardening
- Hardened `/auth/recover` (`verify_google_assertion`), `/auth/mfa/enroll`, coach verification/assignment scoping (`coach_scope.py`), granular `admin_ops.py` permissions, billing/refund ownership checks, two-step refund settlement (`/execute`), offline `EVENT_CHECKIN` sync & conflict mutation, and production Docker build args + persistent upload volumes.
- Wired Student Portal UPI/Razorpay checkout UI (`P2-09`).
- Added `services/api/tests/test_milestone_a_security.py`.
