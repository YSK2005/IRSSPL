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


---

## [2026-12-15] Admin Architecture, Granular RBAC, Dynamic Task Allocation & Versioned Pricing

- **Database & Migrations**: Added `b2c3d4e5f6a7_step2_admin_groups_permissions_and_pricing_versions.py` (`admin_responsibility_groups`, `admin_group_assignments`, `approval_limits`, `task_assignment_history`, `fee_plan_versions`, extended `admin_task`, `fee_plans`, and `invoices.pricing_snapshot`).
- **Security & Dev Seed**: Disabled legacy unrestricted `IRSSPL-AD-000001` (`INACTIVE`, permissions & sessions revoked), enforced MFA for `ADMIN`/`SUPER_ADMIN` when enabled, revoked sessions on permission/group changes, and updated `scripts/seed_dev.py` to generate unique per-account dev passwords and abort in production.
- **Task Routing**: Added `services/api/app/services/task_routing_service.py`, `POST /api/v1/admin/tasks`, `POST /api/v1/admin/tasks/{id}/status`, and `GET/PUT /api/v1/admin/task-routing-rules`.
- **Super Admin Pricing**: Added versioned `FeePlanVersion` history (`GET /api/v1/superadmin/fee-plans/{id}/versions`, `POST /publish`), taxes (`tax_rate_bps`), coach compensation policies, and immutable `Invoice` pricing snapshots.
- **Admin Portal**: Updated `apps/admin/src/app/page.tsx` and `apps/public/src/app/admin/page.tsx` to gate all departmental tabs by granular permissions.


### Connected Registration, Payment & Assignment Workflow
- **Registration Wizard**: Updated `apps/public/src/app/register/student/page.tsx` and `apps/public/src/app/register/coach/page.tsx` to 3-step Google OAuth -> Aadhaar (`Verify Aadhaar` / `Skip for Now`) -> Role-Specific Form -> Immediate Limited Dashboard redirect.
- **Database & APIs**: Added `c3d4e5f6a7b8_add_reg_identity_and_location_fields.py`, `identity_verification_service.py`, `notification_service.py`, `GET /api/v1/registrations/aadhaar/status`, `POST /api/v1/registrations/google/check`, `GET /api/v1/payments/verification-queue`, and `GET /api/v1/org/assignment-overview`.
- **Portals**: Added 7-stage Onboarding Progress Tracker to `apps/student/src/app/page.tsx`, Admin 4 Payment Verification Queue and Admin 1 Assignment Overview to `apps/admin/src/app/page.tsx` (synced to `apps/public`).
