# IRSSPL API Specification Overview

All endpoints are served under `/api/v1` (OpenAPI docs at `/api/docs` when FastAPI is running).

| Router Module (`services/api/app/api/v1/`) | Prefix / Domain | Key Endpoints |
| --- | --- | --- |
| `health.py` | `/api/v1/health` | `GET /health` (DB status, rate limiter & object storage backends) |
| `auth.py` | `/api/v1/auth/*` & `/api/v1/me` | `google/onboard`, `password/setup`, `login`, `google/login`, `external-coach/login`, `mfa/enroll`, `mfa/verify`, `mfa/disable`, `recover`, `change-password`, `sessions`, `sessions/{id}/revoke`, `logout`, `logout-all`, `GET /me` |
| `registration.py` | `/api/v1/registrations/*` | `POST /student`, `POST /coach`, `GET /{id}/status`, `POST /photo`, `POST /coach/certificates` |
| `public.py` | `/api/v1/public/*` | `academies`, `coaches`, `competitions`, `results`, `rankings`, `rulebooks`, `certificates/{code}`, `venue-qr`, `spot-register/{token}`, `verify-token`, `verify/{token}` |
| `student.py` | `/api/v1/student/*` | `profiles`, `profile`, `membership`, `training`, `leave`, `analytics`, `competitions`, `competitions/enter`, `invoices`, `consent` |
| `coach.py` | `/api/v1/coach/*` | `overview`, `batches`, `batches/{id}/schedule-notice`, `students/{code}/emergency-medical`, `attendance`, `timings`, `assessments`, `byoc-requests`, `byoc-requests/{id}/respond` |
| `admin.py` & `admin_ops.py` | `/api/v1/admin/*` | Task claiming/reassign/escalate/decision + permission-gated `overview`, `registrations*`, `guardian-links*`, `academies`, `batches*`, `competitions`, `venue-qrs`, `results*`, `invoices*` |
| `superadmin.py` | `/api/v1/superadmin/*` | `overview`, `academies*`, `admins*`, `settings`, `rulebooks`, `approvals*`, `audit-logs`, `retention/run` |
| `org_mem.py` | `/api/v1/org/*`, `/memberships*`, `/credentials*` | Transfers, enrollments, personal coaching, membership plans, payment-gated card issuance, PDF/PNG exports |
| `safe_lea.py` | `/api/v1/medical*`, `/safety*`, `/league*` | Restricted medical profiles, pre-session safety checklists, safeguarding incidents, seasons, teams, trials, rosters |
| `evt_res.py` | `/api/v1/categories*`, `/competitions*`, `/events*`, `/races*`, `/results*`, `/protests*`, `/certificates*` | Category templates, BYOC event coach accreditation, bibs, check-in, isolated race timing, versioned results, protests, rankings, certificates (`/me`, `/{code}/export`) |
| `bil_fin_spn.py` | `/api/v1/payments*`, `/webhooks*`, `/refunds*`, `/finance*`, `/expenses`, `/sponsors*` | Payment intents, HMAC webhook settlement, offline proofs, two-step refund decision/execution, period close/reopen, ledger reconciliation, sponsorship CRM |
| `com_prv_off.py` | `/api/v1/announcements*`, `/notifications*`, `/stream/events`, `/policies*`, `/privacy*`, `/legal-holds*`, `/sync*` | CMS announcements, notifications, real-time SSE stream, policies, privacy requests + legal hold blocks, offline sync queue + conflict resolution |
| `ops_extra.py` | `/api/v1/files*`, `/api/v1/support*` | File upload intent/upload/download (`S3` or persistent volume) with magic-byte validation, support ticket workflows |
