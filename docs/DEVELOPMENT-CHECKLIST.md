# IRSSPL Platform Development Checklist

Last updated: Milestone D Portal & Public Closure Verified (`22 passed` in `pytest`, full lint/typecheck/Next.js builds passing)

---

## Step 1 — Documentation and Planning (`M0`)
- [x] Save complete approved PRD/SRS v1.1 to `docs/IRSSPL-PRD-SRS-v1.1.md`
- [x] Review all Q01–Q96 requirements and binding amendments `CR-01`, `CR-02`, `CR-03`
- [x] Create system architecture blueprint (`docs/ARCHITECTURE-BLUEPRINT.md`)
- [x] Define 16-schema PostgreSQL database architecture (`docs/DATABASE-ARCHITECTURE.md`)
- [x] Define module dependencies, milestones `M0–M8`, and open decisions (`docs/MODULE-DEPENDENCIES-AND-MILESTONES.md`)
- [x] Create living development checklist (`docs/DEVELOPMENT-CHECKLIST.md`)
- [x] User approval to proceed to Step 2 — Project Foundation (`M1`)

---

## Step 2 — Project Foundation (`M1`)
- [x] Scaffold monorepo (`apps/public`, `apps/student`, `apps/coach`, `apps/admin`, `apps/superadmin`, `packages/ui`, `packages/shared`, `services/api`)
- [x] Preserve existing 3D landing page (`src/`) exact same inside `apps/public`
- [x] Configure Next.js + TypeScript + Tailwind + shadcn/ui across all 5 frontend apps
- [x] Configure FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic + PostgreSQL + Redis
- [x] Configure `.env.example`, shared UI/API packages, and local dev scripts
- [x] Verify build, lint, and landing page visual parity

---

## Step 3 — Authentication and Authorization (`FR-IAM`)
- [x] Google OAuth/OIDC onboarding & verified recovery flow
- [x] Permanent User ID issuance (`IRSSPL-ST-XXXXXX` / `IRSSPL-CO-XXXXXX`) + Argon2id password setup & login
- [x] Mandatory MFA for Admin & Super Admin; optional MFA for Student & Coach
- [x] RBAC + ABAC + record-scope backend middleware (default-deny)
- [x] Multiple central Admin accounts with `ACCOUNT_PERMISSION` scopes & atomic `ADMIN_TASK` claiming

---

## Step 4 — Public Website Integration (`FR-REG`, `FR-EXT`)
- [x] Wire existing landing page CTA buttons without altering landing page design
- [x] Implement public Student & Guardian registration routes
- [x] Implement public Coach registration routes
- [x] Implement public Login & Membership info/verification routes (`/public/verify/{token}`)
- [x] Implement **external-only venue QR** competition registration (`FR-EXT`) with member redirect

---

## Step 5 — Portal Development (`M2–M6`)
- [x] 5.1 **Super Admin Portal** (`apps/superadmin`) + backend services (academies, Admin accounts/permissions, master settings, fee rules, rulebooks, critical approvals, audit)
- [x] 5.2 **Admin Portal** (`apps/admin`) + backend services (task queue, verifications, guardian links, batches/assignments, event QR/schedules/officials/results, routine finance)
- [x] 5.3 **Student / Parent Portal** (`apps/student`) + backend services (child switcher, profile, membership/digital card, training/attendance, analytics, competition/BYOC entry, bills/refunds, consent)
- [x] 5.4 **Coach Portal** (`apps/coach`) + backend services (verification, assignments, batch attendance, stopwatch/laps, performance assessments, trials/rosters, event coach confirmation/check-in)

---

## Step 6 — Core Business Modules (`FR-REG` through `FR-OFF`)
- [x] Registration, identity checks & guardian verification (`FR-REG`)
- [x] Academy, batch, personal coaching & transfer workflows (`FR-ORG`)
- [x] Annual membership, payment-gated entitlement & signed QR digital cards (`FR-MEM`)
- [x] Training plans, QR/manual attendance & leave approvals (`FR-TRN`)
- [x] Monotonic stopwatch, multi-athlete lap timing & performance charts (`FR-PER`)
- [x] Medical profiles, pre-session safety checklists & incident escalation (`FR-SAFE`)
- [x] League seasons, teams, trials, nominations & locked rosters (`FR-LEA`)
- [x] Competition setup, category templates, heats/seeding & conflict detection (`FR-EVT`)
- [x] External-only venue QR registration (`FR-EXT`) & Bring-Your-Own-Coach association (`FR-BYC`)
- [x] Bibs, check-in & manual official race timing (`FR-RACE`)
- [x] Rulebook scoring, manual qualification confirmation, protests, rankings & QR certificates (`FR-RES`)
- [x] Fee plans, invoices, UPI/gateway webhooks, offline proof & idempotent entitlements (`FR-BIL`)
- [x] Refunds, append-only central ledger, expenses & period close (`FR-FIN`)
- [x] Sponsorship CRM, packages, exclusivity, agreements & aggregate reports (`FR-SPN`)
- [x] Public CMS, multi-channel notifications & PDF/Excel/CSV exports (`FR-COM`)
- [x] Privacy/consent versioning, deletion requests & legal holds (`FR-PRV`)
- [x] PWA IndexedDB/localStorage offline sync queue & conflict resolution (`FR-OFF`)

---

## Step 7 — Testing and Deployment (`M7–M8`)
- [x] Unit, API contract, Alembic schema & cross-portal E2E tests (`22 passed` in `pytest` including `test_milestone_a_security.py`, `test_milestone_b_flows.py`, `test_milestone_c_infra.py` & `test_milestone_d_remaining.py`)
- [x] Branded Certificate PDF export, SSE event stream (`/api/v1/stream/events`), public `/about`/`/coaches`/`/contact` + `/public/coaches`, Admin task escalation/reassignment & evidence file viewer, Super Admin health telemetry + retention purge + audit CSV export, and Coach scoped emergency medical + batch schedule notice (`Milestone D` verified)
- [x] Public `/recover` & `/register/status`, Student overview/analytics/support/security, Coach multi-athlete crash-recovering stopwatch & External Coach Restricted Mode (`7.17`), Admin permission-filtered nav & support queue (`Milestone B` verified)
- [x] Distributed Redis rate-limiter fallback, S3 object storage adapter, PostgreSQL `SKIP LOCKED` outbox worker, and complete Section 19 documentation suite (`Milestone C` verified)
- [x] Security headers, default-deny RBAC, granular `admin_ops`/`bil_fin_spn` permissions, coach batch/athlete scope, Google recovery token verification, MFA secret overwrite guard, split refund approval/execution, offline `EVENT_CHECKIN`/conflict mutation, Docker `NEXT_PUBLIC_*` build args & persistent upload volumes (`Milestone A` verified)
- [x] Security headers, default-deny RBAC, sliding-window rate limits, concurrency/load burst (`T13`) & webhook HMAC replay tests
- [x] RPO/RTO backup & restore verification drill (`scripts/backup_restore_drill.py` / `T14`)
- [x] PWA manifests + service workers, IndexedDB offline persistence, light/dark + EN/HI/MR UI, public catalog routes (`/academies`, `/rulebook`, `/certificates`, `/policies`, `/support`), file uploads (`/files/upload-intent`) & support ticketing
- [x] Transactional outbox worker (`services/worker/worker.py`) + SMTP/Razorpay integration adapters & production containerization (`docker-compose.prod.yml`)
- [x] CI/CD workflow (`.github/workflows/ci.yml`), edge proxy (`infra/nginx.conf`), production env template (`infra/.env.prod.example`), Postgres verifier (`scripts/verify_postgres_redis.ps1`), HTTP load benchmark (`scripts/load_test.py`) & `M8` runbook (`docs/PILOT-AND-LAUNCH-RUNBOOK.md`)
- [x] Live PostgreSQL 16 & Redis 7 deployment verified (`irsspl-postgres` + `irsspl-redis`, `alembic upgrade head`, `seed_dev.py`, `worker.py --once`, `pg_dump` TOC verified)
- [ ] Interactive visual Chrome DevTools / accessibility / offline-reload QA, 20k/2k PostgreSQL load test & external penetration test
- [ ] Section 9 business/legal approvals, controlled multi-academy pilot & single complete public production release (`M8`)
