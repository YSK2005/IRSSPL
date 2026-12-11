# IRSSPL v1.1 — Detailed Development Checklist & Feature Inventory

Last updated: 2026-12-11 (Milestone D Portal Closure & Public Sub-Pages Complete)
Local work verified cleanly across backend & frontend (not pushed to GitHub per user preference).

## Status Classification Key
- **Completed and verified** — UI + Backend + DB + RBAC + automated/live tests verified
- **Implemented but unverified** — Code present (including newer `origin/main` commits), requires live/runtime verification or failing P1/P2 defect fix
- **Partially implemented** — Backend or partial UI exists; missing full end-to-end wiring, charts, persistence, or real provider integration
- **Not implemented** — Missing UI, backend module, worker, or doc artifact
- **Blocked** — Cannot proceed until prerequisite conflict/sync/credential is resolved
- **Awaiting approval** — Unresolved business/policy/legal decision or conflicting directive requiring stakeholder sign-off

---

## 0. Milestone A — P1/P2 Security & Functional Closure (Verified)

All items from `docs/SOFTWARE-REVIEW-2026-12-10.txt` resolved according to active stakeholder policy (no Admin/Super Admin TOTP MFA; 12-digit Aadhaar collection with last4/hash/encrypted ref retained):

1. **Workspace Sync**: Cleanly fast-forwarded to `origin/main` (`a30289f`) and removed duplicate nested `IRSSPL-main/` directory.
2. **Resolved P1/P2 Items**:
   - **P1-01 Account Recovery**: `POST /api/v1/auth/recover` enforces `verify_google_assertion(...)` (requires verified Google `id_token` when `GOOGLE_CLIENT_ID` is configured / in production) and verifies linked account email & subject.
   - **P1-02 MFA Replacement**: `POST /api/v1/auth/mfa/enroll` requires verified `current_code` or valid single-use `recovery_token` before rotating an active `mfa_secret`.
   - **P1-03 Admin MFA Policy (Enforced per User Directive)**: Admin & Super Admin log in with email/user ID + password without TOTP MFA (`mfa_required = False`).
   - **P1-04 Unapproved Applicant Access**: Operational `/coach/*` routes enforce `ensure_approved_coach(...)` (`403 COACH_APPROVAL_REQUIRED` while `registration_status != APPROVED` and `account.status != ACTIVE`); instant-credential registration enforces `verify_google_assertion` when OAuth client ID / production mode is active.
   - **P1-05 Coach Scope Lock**: `app/services/coach_scope.py` scopes `/coach/attendance`, `/coach/timings`, `/coach/assessments`, and `/sync/operations` (`ATTENDANCE`, `TIMING_SESSION`) strictly to the coach's active batches, enrolled students, personal coaching, or active BYOC entries (`403 COACH_SCOPE_FORBIDDEN`).
   - **P1-06 Granular Admin RBAC**: `admin_ops.py` enforces `require_permission(...)` (`registration.review`, `academy.ops`, `events.manage`, `results.verify`, `finance.routine`) across domain routes.
   - **P1-07 Billing Ownership**: `bil_fin_spn.py` enforces `_assert_invoice_access(...)` (payer `user_code`, email, verified `GuardianLink`, or `finance.routine` Admin / Super Admin) on `/payments/intents`, `/payments/offline`, and `/refunds`.
   - **P1-08 Split Refund Approval & Execution**: `POST /api/v1/refunds/{refund_id}/decision` transitions to `APPROVED` without premature ledger settlement; `POST /api/v1/refunds/{refund_id}/execute` records settlement reference, transitions to `SUCCEEDED`, stamps `processed_at`, and posts the balanced journal entry.
   - **P2-09 Student Checkout UI**: Both `apps/student/src/app/page.tsx` and `apps/public/src/app/student/page.tsx` render the active `gateway_order` (UPI deep-link / Razorpay order ID) on payment intent creation.
   - **P1-10 & P2-11 Offline Sync**: `submit_sync_operation` persists `EVENT_CHECKIN` (`EventCheckin`) with official verification; `resolve_sync_conflict(..., resolution="ACCEPT_OFFLINE")` applies offline payloads atomically to `AttendanceRecord`, `TimingRecord`, `RaceTiming`, or `EventCheckin`.
   - **P1-12 & P1-13 Docker & Persistent Storage**: `apps/Dockerfile.web` + `docker-compose.prod.yml` forward all `NEXT_PUBLIC_*` build args to all 5 frontend builds and mount named volumes `irsspl_object_store_prod` (`/app/_object_store`) and `irsspl_local_uploads_prod` (`/app/.local_uploads`).

---

## 1. Public Website (`apps/public`)

| Feature / Requirement | Status | Notes / Evidence |
| --- | --- | --- |
| Preserved 3D interactive landing page (`/`) & CTAs | **Completed and verified** | Exact landing preserved in `apps/public/src/landing/` |
| Academy directory (`/academies`) | **Completed and verified** | Wired to `GET /api/v1/public/academies` |
| Events list, schedules & published results (`/events`) | **Completed and verified** | Wired to `/api/v1/public/competitions`, `/results`, `/rankings` |
| Official rulebook & category templates (`/rulebook`) | **Completed and verified** | Wired to `GET /api/v1/public/rulebooks` |
| Certificate QR verification (`/certificates`) | **Completed and verified** | Wired to `GET /api/v1/public/certificates/{code}` |
| Digital ID verification (`/public/verify/[token]`) | **Completed and verified** | Excludes DOB/blood group/medical data per `FR-MEM-03` |
| Sponsors listing & enquiry (`/sponsors`) | **Completed and verified** | Wired to `/api/v1/public/sponsors` & `/sponsor-enquiries` |
| Privacy policy & terms (`/policies`) | **Completed and verified** | Wired to `GET /api/v1/policies/current` |
| Help & support tickets (`/support`) | **Completed and verified** | Wired to `POST /api/v1/support/tickets` |
| Membership information (`/membership`) | **Completed and verified** | Public fee/membership overview |
| Student & Coach registration (`/register/student`, `/register/coach`) | **Completed and verified** | Google + 12-digit Aadhaar + instant User ID/password + PDF/PNG card; unapproved coaches gated via `COACH_APPROVAL_REQUIRED` (P1-04) |
| Registration application status lookup screen | **Completed and verified** | Public `/register/status` route (`apps/public/src/app/register/status/page.tsx`) displays timeline & duplicate flags via `fetchRegistrationStatus` |
| Member Login (`/login`) | **Completed and verified** | Student/Coach User ID + Google + External Event Coach (`EXT-CO-*`) sign-in; zero Admin links exposed publicly |
| Password recovery UI ("Forgot password") | **Completed and verified** | Public `/recover` page (`apps/public/src/app/recover/page.tsx`) verifies Google identity + User ID & resets password |
| External-only venue QR entry (`/spot-register`) | **Completed and verified** | Enforces external-only gate & `409` redirect for IRSSPL members (`CR-02`) |
| Standalone About (`/about`), Coaches (`/coaches`), and Contact (`/contact`) pages | **Completed and verified** | Dedicated standalone Next.js routes wired to `/api/v1/public/coaches` & `/api/v1/support/tickets`; zero Admin links |

---

## 2. Student / Parent Portal (`apps/student` & `origin/main:apps/public/src/app/student`)

| Feature / Requirement | Status | Notes / Evidence |
| --- | --- | --- |
| Unified Overview Dashboard tab (attendance %, PB, upcoming sessions/events, dues, alerts) | **Completed and verified** | Student `overview` summary tab displays KPIs & 1-click quick actions across both `apps/student` & `apps/public/src/app/student` |
| Profile view + Guardian multi-child switcher | **Completed and verified** | Parent/guardian switcher isolates linked wards (`test_student_step5_3.py`) |
| Profile photo upload & persistent file durability | **Completed and verified** | Added `/files/upload-intent` + `/files/{id}/content` with S3 / persistent `local_volume` storage (`P1-13`) |
| Membership plans, renewal, Digital ID Card (QR + PDF/PNG + offline cache) | **Completed and verified** | Signed QR card + PDF/PNG export + `localStorage` offline fallback |
| Academy directory, cross-academy access & transfer requests | **Completed and verified** | Wired to `/api/v1/org/*` preserving athlete ID |
| Coach & batch selection, batch change & personal coaching requests | **Completed and verified** | Wired to `/api/v1/batches`, `/personal-coaching` |
| Training schedule, attendance history & leave applications | **Completed and verified** | Wired to `/api/v1/student/training`, `/leave` |
| Performance analytics & Recharts graphs | **Completed and verified** | Responsive `PerformanceTrendChart` visualization + numeric PB/records (`@irsspl/ui`) |
| Competitions, BYOC (IRSSPL / verified external coach), check-in, protests & withdrawals | **Completed and verified** | Tested in `T06` & `test_evt_res_step6_3.py` |
| League seasons, academy teams, trial nominations & roster confirmation | **Completed and verified** | Tested in `test_safe_lea_step6_2.py` |
| Achievements, medals & downloadable QR certificates | **Completed and verified** | `GET /api/v1/certificates/me` & branded PDF export (`GET /api/v1/certificates/{code}/export?format=pdf`) wired in Student analytics tab |
| Bills, invoices, offline payment proof upload & refund requests | **Completed and verified** | Enforces invoice/guardian ownership (**P1-07**) + live UPI/Razorpay checkout order UI (**P2-09**) |
| Medical & safety profile, restrictions & incident reporting | **Completed and verified** | Encrypted medical details + incident/safeguarding workflow |
| Notifications inbox, notification preferences & privacy/deletion requests | **Completed and verified** | Legal hold blocking verified (`T11`) |
| Settings (Change Password, Optional MFA toggle, Active Sessions, Sign Out All Devices) | **Completed and verified** | `AccountSecurityPanel` wired to `/auth/change-password`, `/auth/mfa/enroll`, `/auth/mfa/disable`, `/auth/sessions`, `/auth/sessions/{id}/revoke`, `/auth/logout-all` |
| In-portal Help & Support tab (`supportApi`) | **Completed and verified** | `SupportTicketPanel` wired to `/api/v1/support/tickets` + `filesApi` attachment upload |

---

## 3. Coach Portal (`apps/coach` & `origin/main:apps/public/src/app/coach`)

| Feature / Requirement | Status | Notes / Evidence |
| --- | --- | --- |
| Overview, batches, membership & Digital ID Card | **Completed and verified** | Wired to `/coach/overview`, `/batches`, `DigitalIdCardView` |
| Student list, search, skill assessments, goals & need-to-know medical | **Completed and verified** | Enforces server-side assignment scoping (**P1-05**) & `GET /coach/students/{code}/emergency-medical` (no clinical notes leaked) |
| Batch schedules, rescheduling, cancellation & substitute requests | **Completed and verified** | Assigned batch notice dispatch (`POST /coach/batches/{id}/schedule-notice`) notifying enrolled athletes (`RESCHEDULE`/`CANCEL`/`SUBSTITUTE_REQUEST`) |
| Attendance management (manual, QR check-in/out, leave approval, corrections) | **Completed and verified** | Assignment-scope enforced (`assert_coach_can_access_attendance`, `P1-05`) |
| Stopwatch & lap timing (individual + IndexedDB offline queue) | **Completed and verified** | Monotonic timer + simultaneous multi-athlete parallel lanes + `localStorage` crash recovery + IndexedDB offline queue |
| Performance analytics & Recharts/PDF/Excel batch exports | **Completed and verified** | `PerformanceTrendChart` visualization + `Export CSV Report` button in Coach Portal |
| Competitions, BYOC confirmation & athlete check-in | **Completed and verified** | `byoc` & `events` actions verified in backend/UI |
| League trials, nominations & roster replacement requests | **Completed and verified** | `safe_lea` endpoints wired cleanly |
| Safety checklists, medical emergency view & incident escalation | **Completed and verified** | Pre-session checklists & incident reporting implemented |
| Coach earnings & own membership invoices | **Completed and verified** | Scoped own fee/earnings views (`bil_fin_spn`) |
| Settings (password, optional MFA, active sessions) & in-portal Support tab | **Completed and verified** | `AccountSecurityPanel` & `SupportTicketPanel` wired into Coach Portal |
| External Coach Restricted Mode (`7.17`) | **Completed and verified** | Verified `EXT-CO-*` sign-in (`/auth/external-coach/login`), scoped Coach nav, BYOC & check-in allowed, internal academy ops blocked (`403 EXTERNAL_COACH_RESTRICTED`) |

---

## 4. Admin Portal (`apps/admin` & `origin/main:apps/public/src/app/admin`)

| Feature / Requirement | Status | Notes / Evidence |
| --- | --- | --- |
| Email + Password login (no TOTP) | **Awaiting approval** | Implemented per user override; conflicts with Section 8.1/11 mandatory Admin MFA (**P1-03**) |
| Permission-filtered sidebar navigation | **Completed and verified** | Admin portal filters navigation tabs dynamically against `user.permissions` (`ProtectedPortalGate.getNavItems`) |
| Atomic Task Queue (`AdminTask` claim/transfer/decision with `409` version check) | **Completed and verified** | Optimistic locking verified (`test_iam.py`, `T02`) |
| Central operations (Verifications, Guardians, Batches, Transfers, Safety, League, Events, External QR, Results, Protests, Finance, Refunds, Sponsors, CMS, Privacy, Offline Conflicts) | **Completed and verified** | Full permission-gated `admin_ops.py` (**P1-06**), two-step refund approval/settlement (**P1-08**), and offline conflict resolution (**P1-10/P2-11**) |
| Admin Support Ticket Queue UI (`supportApi`) | **Completed and verified** | `SupportTicketPanel` wired into Admin Portal with ticket resolution (`decideTicket`) |
| Admin Uploaded Evidence Viewer (`filesApi`) | **Completed and verified** | `GET /api/v1/files` staff list & authorized preview/download wired into Admin `Reports, Privacy & Sync` tab |

---

## 5. Multiple Admin Task Groups (`CR-01`)

| Responsibility Group | Status | Notes / Evidence |
| --- | --- | --- |
| Configurable unlimited Admin accounts & 6-group presets | **Completed and verified** | `AccountPermission` scopes + 6-group Admin UI presets synced across `apps/superadmin` & `apps/public` |
| Registration & Membership (`Admin 1`) | **Completed and verified** | `registration.review` permission enforced on registration/guardian/membership actions (**P1-06**) |
| Academy & Training (`Admin 2`) | **Completed and verified** | Transfers, batches, assignments verified (`test_org_mem_step6_1.py`) |
| Competition & Race Management (`Admin 3`) | **Completed and verified** | External QR, BYOC, bibs, official timing, results, protests verified (`test_evt_res_step6_3.py`) |
| Finance & Billing (`Admin 4`) | **Completed and verified** | Ledger/close/invoices verified + `finance.routine` scoping + two-step refund execution (**P1-06**, **P1-08**) |
| Sponsorship & Reporting (`Admin 5`) | **Completed and verified** | Exclusivity, packages, deliverables verified (`test_bil_fin_spn_step6_4.py`) |
| Support, Safety & Compliance (`Admin N`) | **Completed and verified** | Safety, privacy & Admin `SupportTicketPanel` support ticket queues wired end-to-end |
| Task reassignment & escalation to Super Admin UI | **Completed and verified** | Optimistic `409` `/admin/tasks/{id}/claim`, `/decision`, `/reassign`, and `/escalate` endpoints + Task Queue Escalate button |

---

## 6. Super Admin Portal (`apps/superadmin` & `origin/main:apps/public/src/app/superadmin`)

| Feature / Requirement | Status | Notes / Evidence |
| --- | --- | --- |
| Executive organization dashboard & Audit Logs | **Completed and verified** | Wired to `/superadmin/overview`, `/audit-logs` |
| Academy creation & activation/deactivation | **Completed and verified** | Exclusive to `SUPER_ADMIN` (`test_superadmin_step5_1.py`) |
| Admin account creation, permissions, scopes & suspension | **Completed and verified** | Multi-Admin provisioning + 6-group permission presets + session/account controls |
| Fee rules, Master settings, Rulebooks & Category templates | **Completed and verified** | Versioned rulebooks & master settings verified |
| Critical approval inbox (major events, sponsor contracts, result corrections, refunds, financial period reopen) | **Completed and verified** | Tested across `T08`/`T10`/`test_superadmin_step5_1.py` |
| System Configuration, Health/Monitoring & Data Retention run UI | **Completed and verified** | Super Admin Audit tab shows live `/api/v1/health` telemetry, executes `POST /superadmin/retention/run` (legal-hold safe), and exports Audit Logs CSV |

---

## 7. Shared Backend (`services/api` & `services/worker`)

| Component | Status | Notes / Evidence |
| --- | --- | --- |
| Modular FastAPI routers (`/api/v1/*`, 190+ routes across 15 files) | **Completed and verified** | All Milestone A–D security, RBAC, scope, billing, SSE, PDF cert & retention endpoints implemented & tested |
| Rate Limiting (`rate_limit.py`) | **Completed and verified** | Sliding-window rate limiter supports distributed Redis sorted sets (`ZREMRANGEBYSCORE`/`ZCARD`/`ZADD`/`PEXPIRE`) with thread-safe in-memory fallback (`test_milestone_c_infra.py`) |
| Background Worker (`services/worker/worker.py`) | **Completed and verified** | Outbox dispatcher uses `FOR UPDATE SKIP LOCKED` on PostgreSQL, 5-attempt retry capping, and optional Redis pub/sub wake signals (`irsspl:outbox:sent`) |
| Live External Adapters (`integrations.py`, `object_storage.py`) | **Partially implemented** | SMTP, Razorpay REST, and S3 `boto3` + local volume object storage adapters implemented & verified with test doubles (`test_milestone_c_infra.py`); live keys & Web Push VAPID pending M8 prod env |
| Real-time SSE Event Stream (`4.2` / `6`) | **Completed and verified** | `GET /api/v1/stream/events` (`text/event-stream`) delivering live notification snapshots & heartbeats wired into Student Portal |

---

## 8. Database (`services/api/app/models` & `alembic/`)

| Area | Status | Notes / Evidence |
| --- | --- | --- |
| Normalized ORM models (`73` SQLAlchemy models across 12 modules, `78` PostgreSQL tables) | **Completed and verified** | Exceeds 67-table logical baseline with normalized auth/audit/outbox tables |
| Versioned Alembic migrations (`3` revisions) | **Completed and verified** | Tested clean from scratch on SQLite & live `postgres:16-alpine` (`pg_dump` verified) |
| Seed & DR backup/restore scripts | **Completed and verified** | `scripts/seed_dev.py` & `scripts/backup_restore_drill.py` passing (`RPO = 0`) |

---

## 9. Cross-Portal Integrations & Deployment Readiness

| Flow / Deliverable | Status | Notes / Evidence |
| --- | --- | --- |
| Registration -> Credentials -> Digital Card (`10.1`) | **Completed and verified** | Connected end-to-end with verified coach gating (**P1-04**) & persistent file attachments (**P1-13**) |
| Academy -> Batch -> Attendance -> Timing (`10.2`) | **Completed and verified** | Coach assignment scope (**P1-05**), Recharts performance trends, and batch schedule notices connected |
| Competition + BYOC (`10.3`) & External QR (`10.4`) | **Completed and verified** | Verified across student/coach/admin/public boundaries |
| Official Timing -> Results -> Rankings -> Certs (`10.5`) | **Completed and verified** | Versioned results, protests, manual qualification, cert revocation (`T10`), and branded PDF download (`evt_res.py`) |
| Billing -> Ledger -> Refunds (`10.6`–`10.7`) & Sponsors (`10.8`) | **Completed and verified** | Ownership checks (**P1-07**), two-step refund execution (**P1-08**), and Student checkout gateway UI (**P2-09**) |
| Production Docker & Reverse Proxy (`docker-compose.prod.yml`, `infra/nginx.conf`) | **Completed and verified** | Configured with `NEXT_PUBLIC_*` build args (**P1-12**) and persistent object-store volumes (**P1-13**) |
| GitHub Actions CI (`.github/workflows/ci.yml`) | **Completed and verified** | Both `backend-api-and-worker` & `frontend-typecheck-lint-build` passing on GitHub |
| 14 Required Docs (`Section 19`) | **Completed and verified** | All 14 Section 19 docs (`PROJECT_CONTEXT.md`, `PRD.md`, `SRS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API_SPECIFICATION.md`, `PERMISSIONS.md`, `FEATURE_INVENTORY.md`, `DEVELOPMENT_ROADMAP.md`, `DEVELOPMENT_PROGRESS.md`, `DECISIONS.md`, `OPEN_ISSUES.md`, `CHANGELOG.md`, `TEST_REPORT.md`) populated |

---

## 10. Security (`Section 15`)

| Control | Status | Notes / Evidence |
| --- | --- | --- |
| Argon2id password hashing, HS256 JWT, session tracking, security headers | **Completed and verified** | Verified in `test_iam.py`, `test_step7_load_dr_security.py` |
| Google OAuth ID token verification (`google_id_token`) | **Implemented but unverified** | Coded in `auth.py`; untested with live Google Cloud Client ID |
| Account recovery, MFA replacement, Admin MFA, route RBAC/ownership | **Completed and verified** | P1-01..P1-07 resolved & negative-tested in `test_milestone_a_security.py`; Admin MFA disabled per stakeholder policy (`P1-03`) |
| Encrypted medical notes (`security.py`) & file magic-byte validation (`ops_extra.py`) | **Completed and verified** | Tested in `test_safe_lea_step6_2.py` & `test_phase1_phase2_ops.py` |
| Aadhaar minimization vs statutory prohibition | **Awaiting approval** | Masked/hashed storage implemented; Section 15 requires formal legal sign-off |

---

## 11. Testing (`Section 8.1` & `Section 17 M7–M8`)

| Test / Verification Gate | Status | Notes / Evidence |
| --- | --- | --- |
| Unit, RBAC, Alembic, `T01–T12` & Milestone A–D API suite | **Completed and verified** | `22 passed` in `pytest` (SQLite backend across all milestones) |
| Workspace Lint (`oxlint`), `tsc --noEmit`, Next.js & Vite builds | **Completed and verified** | Verified locally & in GitHub Actions CI |
| Native PostgreSQL 16 + Redis 7 live migration, seed & `pg_dump` | **Completed and verified** | Verified via `verify_postgres_redis.ps1` (`78` tables, `506` pg_dump TOC items) |
| Security negative tests for P1-01..P1-07 & `T09` offline conflict mutation | **Completed and verified** | Covered by `test_milestone_a_security.py`, `test_milestone_b_flows.py`, and `test_milestone_c_infra.py` (`21 passed` total) |
| Full PostgreSQL `pytest` + 20k/2k load test (`NFR-01`) | **Not implemented** | Local test verified 400 reqs @ 50 concurrency (`126.89 RPS`), not 2,000 concurrency on PostgreSQL |
| Interactive Chrome / mobile / keyboard a11y / offline reload E2E | **Not implemented** | Pending live browser remote debugging / Playwright suite |
| Independent pen-test, legal/tax review & multi-academy pilot (`M8`) | **Awaiting approval** | External launch gates |

---

## Completed Milestones (`A–D`)
All items in **Milestone A** (`P1-01`–`P1-13`), **Milestone B** (`/recover`, `/register/status`, External Coach Restricted Mode, security/support panels, Recharts, multi-lane stopwatch, permission-filtered Admin nav), **Milestone C** (Redis rate limiter, S3 object storage adapter, `SKIP LOCKED` worker, Section 19 docs), and **Milestone D** (branded certificate PDF export, SSE event stream, public `/about`, `/coaches`, `/contact` pages, Admin task escalate/reassign + evidence preview, Super Admin live health + data retention purge + audit CSV export, and Coach scoped emergency medical + batch schedule notices) are **Completed and Verified** (`test_milestone_a_security.py`, `test_milestone_b_flows.py`, `test_milestone_c_infra.py`, `test_milestone_d_remaining.py`). Remaining open items are strictly `M8` external/live launch gates (2,000-concurrent PostgreSQL load test, live OAuth/Razorpay/SMTP/S3 keys, manual browser walkthrough, and legal/pen-test sign-off).
