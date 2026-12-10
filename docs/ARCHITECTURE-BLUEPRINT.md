# IRSSPL System Architecture Blueprint (Step 1 / M0)

> **Scope:** Architectural blueprint for the complete IRSSPL platform derived from `IRSSPL-PRD-SRS-v1.1.md` (Q01–Q96, CR-01–CR-03).  
> **Landing Page Preservation Rule:** The existing Vite + React + Three.js + GSAP 3D landing page currently in `D:\IRSSPL\src\` MUST be preserved **exact same** in design, typography, 3D scenes, colors (Muted Sage Grey, Warm Cream Beige, Deep Burgundy), and scroll choreography when integrated into `apps/public`.

---

## 1. Monorepo Target Topology (Step 2 Target)

```text
IRSSPL/
├── apps/
│   ├── public/          # Next.js App Router (irsspl.in) — hosts exact preserved 3D landing page + public routes (directory, events, results, rankings, registration, external QR entry, verification)
│   ├── student/         # Next.js App Router (student.irsspl.in) — Adult & verified Guardian portal
│   ├── coach/           # Next.js App Router (coach.irsspl.in) — IRSSPL Coaches & scoped External Coaches
│   ├── admin/           # Next.js App Router (admin.irsspl.in) — Multiple central Admins sharing scoped task queue
│   └── superadmin/      # Next.js App Router (superadmin.irsspl.in) — Organization governance, academies, master config, critical approvals
├── packages/
│   ├── ui/              # Shared shadcn/ui + Tailwind primitives, IRSSPL logo SVG, accessible form/table/chart components
│   └── shared/          # Typed API client, Zod schemas, auth/session helpers, RBAC/ABAC nav guards, offline IndexedDB/sync queue
├── services/
│   └── api/             # FastAPI modular monolith (api.irsspl.in) + Celery worker & Alembic migrations + PostgreSQL domain schemas
├── docs/                # PRD/SRS v1.1, Architecture Blueprint, DB Architecture, Milestones, Development Checklist
└── tests/               # Cross-portal E2E (Playwright), API contract & security tests (pytest)
```

---

## 2. Ten-Layer System Architecture

| Layer | Responsibility | Key Technologies & Boundaries |
| --- | --- | --- |
| **01. User Categories & Portals** | 5 parallel categories (`Public`, `Student/Parent`, `Coach`, `Admin`, `Super Admin`) | External coach is a scoped `Coach` category, never a 6th portal. |
| **02. Frontend & Design System** | 5 independent Next.js App Router apps | React, TypeScript, Tailwind, shadcn/ui, React Hook Form + Zod, TanStack Query, Recharts; existing 3D landing page preserved intact inside `apps/public`. |
| **03. Shared App Services** | Auth client, permission-aware nav, API client, PWA/IndexedDB | Offline queue for attendance, stopwatch, official timing, check-in, and cached digital card/QR. |
| **04. Central Backend** | FastAPI modular monolith (`/api/v1`) | 16 domain modules, Pydantic v2, SQLAlchemy 2, Alembic, Celery workers/scheduler, transactional outbox, SSE/WebSockets. |
| **05. Database & Storage** | Managed PostgreSQL + Redis + S3-compatible object store | Normalized domain schemas, Redis cache/rate-limit/broker, private signed URLs for IDs/medical/contracts/certificates. |
| **06. External Integrations** | Google OAuth/OIDC, Razorpay (or equivalent), Email/Web Push, Cloudflare | Google OAuth is onboarding/recovery only (never legal identity proof). |
| **07. Security & Compliance** | Zero-trust controls & child safeguarding | Argon2id password hash, mandatory MFA for Admin/Super Admin, RBAC+ABAC+record-scope checks, audit log, legal holds. |
| **08. Infrastructure & Deploy** | Docker, GitHub Actions, managed cloud (India region) | Separate `dev`/`staging`/`prod`, private DB network, multi-zone HA, PITR backups. |
| **09. Testing & QA** | Automated & pilot gates | Unit, integration, negative-auth, concurrency, load (2,000 concurrent / 20k athletes), DR restore drills, controlled pilot. |
| **10. Future Expansion** | Post-launch capabilities | National rollout, sponsor portal, RFID/photo-finish timing, selective microservice extraction. |

---

## 3. Core Architectural Invariants & Binding Amendments

1. **CR-01 — Multiple Central Admins (Atomic Tasking):**
   - No academy-specific Admin hierarchy. Multiple central Admins share `apps/admin`, scoped by `ACCOUNT_PERMISSION` (`scope`, `expires_at`).
   - All review queues use `ADMIN_TASK` with optimistic locking (`version` / `If-Match`) so concurrent approvals by two Admins commit **at most once** (`409 Conflict` on stale version).
2. **CR-02 — External-Only Venue QR Competition Gate:**
   - `REGISTRATION_QR` is strictly event-scoped (`event_id`, `participant_type`, `token_hash`, `expires_at`).
   - Existing IRSSPL members scanning a venue QR are detected and redirected to normal authenticated `apps/student` / `apps/coach` login.
   - External entrants receive event-only records (`EVENT_ENTRY` / `EVENT_COACH`); **no automatic annual `MEMBERSHIP` or full portal access** is ever granted.
3. **CR-03 — Bring-Your-Own-Coach (Event-Scoped Association):**
   - Athletes select an IRSSPL coach or verified external coach per event via `ENTRY_COACH` (`entry_id`, `event_coach_id`, `confirmation_status`).
   - Backend enforces same-event matching and active safeguarding/accreditation; never mutates `ATHLETE.primary_academy_id` or grants academy/batch access.
4. **Financial & Result Integrity:**
   - All monetary fields use `NUMERIC(12,2)` / integer minor units (`paise`), never IEEE-754 floats.
   - Payment webhooks verify raw-body HMAC signatures and persist durable idempotency keys before triggering membership/entry entitlement via transactional outbox.
   - Official race results (`RACE_RESULT`) are versioned; training stopwatch sessions (`TIMING_SESSION`) never feed official rankings (`RANKING`).

---

## 4. Runtime Data & Auth Flow

```text
Browser / PWA
   │ HTTPS (TLS + Cloudflare WAF)
   ▼
Next.js App (public | student | coach | admin | superadmin)
   │ REST /api/v1 + Idempotency-Key + If-Match
   ▼
FastAPI Modular Monolith (services/api)
   ├── Auth & RBAC/ABAC Middleware (Session/JWT + MFA + Record Scope)
   ├── Domain Services (16 bounded modules)
   ├── PostgreSQL (ACID Transaction + Transactional Outbox)
   ├── Redis (Rate limit, cache, Celery broker)
   └── S3 Private Storage (Pre-signed upload/download intents)
          │
          ▼
Celery Worker (Outbox consumer: Notifications, PDF Cards/Certificates, Standings recalculation)
```

---

## 5. IRSSPL v1.1 — Complete Connected Portal Architecture

### 5.1 Single-Link Unified Deployment & Five User Categories
All five user categories are served from a unified single-link Next.js entrypoint (`apps/public` -> `/`, `/student`, `/coach`, `/admin`, `/superadmin`) while preserving the existing 3D landing page unchanged:

| Category | Route | Core Portal Modules |
| --- | --- | --- |
| **Public Visitor** | `/` & public routes | Academies & training programmes; Public events & schedules; Member registration & login; External-only event QR registration; Published results & rankings; Sponsors, announcements & enquiries; Public ID / certificate verification |
| **Student / Parent** | `/student` | Dashboard & My Profile; Membership & Digital ID; Academy, Transfers & Batch; Safety & Medical; League & Teams; Training, Attendance & Leave; Performance & Personal Bests; Competitions & BYOC; Payments, Invoices & Refunds; Notifications & Privacy |
| **Coach** | `/coach` | Dashboard & Assigned Batches; Membership & Digital ID; Batch Attendance & Leave; Multi-athlete Stopwatch & Laps; Performance, Goals & Feedback; Safety & Checklists; Trials & League Nominations; BYOC & Event Coaching; Offline Sync & Own Payments |
| **Central Admin Portal** | `/admin` | Dashboard & Task Allocation; Task Queue; Student / Coach Verification; Guardian Links; Academies, Batches & Transfers; Safety & League; Events, External QR & Results; Finance, Refunds & Sponsorships; Reports, Privacy & Sync |
| **Super Admin** | `/superadmin` | Executive Dashboard & Governance; Create Academies & Master Data; Admin Accounts & Permissions (with 6 v1.1 task-allocation presets); Membership, Fees & Limits; Rulebooks, Scoring & Eligibility; Master Settings; Templates, Events & Sponsors; Critical Results & Approvals; Audit & Launch Control |

### 5.2 Multiple Central Admins — Configurable Task Allocation Groups
Super Admin creates individual Central Admin accounts with mandatory MFA, granular permissions, approval limits, task queues, concurrency protection, and audit history. One Admin may perform several task groups, or several Admins may share a group (no fixed headcount or separate academy-specific Admin portal):

1. **Admin 1 — Registration & Membership** (`registration.review`, `admin.tasks.manage`): Student/coach application review, ID verification, duplicate detection, guardian consent, background checks, permanent ID issuance, membership renewals, digital ID reissue/revocation.
2. **Admin 2 — Academy & Training** (`academy.ops`, `admin.tasks.manage`): Academy info maintenance, batches/capacity/schedules, coach/athlete assignments, preferred batch & primary academy transfers, cross-academy access, attendance/leave monitoring, safety restrictions.
3. **Admin 3 — Competition & Race** (`events.manage`, `results.verify`, `admin.tasks.manage`): Routine competitions & categories, deadlines/schedules, external-only event QR, external entrant/coach verification, BYOC approvals, trials/rosters, bibs/heats/lanes, manual timing, provisional results/protests, rankings/awards/certificates.
4. **Admin 4 — Finance & Billing** (`finance.routine`, `admin.tasks.manage`): Invoices & fee schedules within policy, offline payment verification, gateway reconciliation, payment reminders, approved discounts/waivers, routine refunds, expenses & academy-wise ledgers, escalating major financial exceptions.
5. **Admin 5 — Sponsorship & Reporting** (`finance.routine`, `events.manage`, `admin.tasks.manage`): Sponsorship enquiries & packages, agreements for Super Admin approval, payments & in-kind tracking, exclusivity/branding checks, deliverables, announcements, operational & aggregate sponsor reports.
6. **Admin N — Support, Safety & Other Duties** (`admin.tasks.manage`): Support tickets, privacy/correction requests, policy/consent records, confidential safeguarding reports, emergency notifications, incident/access log review, escalations (no unrestricted access by default).

### 5.3 Central FastAPI Modular Monolith — Shared Domain Services
1. **Identity & registration** (`Users`, `Guardians`, `Verification`)
2. **Membership & credentials** (`Activation`, `Renewal`, `Signed QR`)
3. **Academy & training** (`Batches`, `Transfers`, `Coaching`)
4. **Attendance & performance** (`Sessions`, `Laps`, `Assessments`)
5. **League & competition** (`Teams`, `Categories`, `External QR`, `BYOC`)
6. **Race timing & results** (`Manual timing`, `Review`, `Rankings`, `Awards`)
7. **Billing & finance** (`Fees`, `Webhooks`, `Refunds`, `Ledger`)
8. **Sponsorship** (`Packages`, `Contracts`, `Deliverables`)
9. **Safety & compliance** (`Medical`, `Consent`, `Privacy`, `Safeguarding`)
10. **Communication & support** (`Notifications`, `Reports`, `Tickets`)

Infrastructure backing: **PostgreSQL** (central relational schemas, transactions, versioned results/finance), **Private S3-compatible storage** (identity documents, photos, cards, certificates), **Redis & Celery** (cache, queues, background jobs, notifications), and **External integrations** (Google OAuth, payment gateway, email, push, QR).

### 5.4 Key Cross-Portal Business Connections & Cross-Cutting Controls
- **01:** Admin verifies registration -> Student / Coach pays -> Membership activated -> Digital ID issued
- **02:** Super Admin creates academy -> Admin assigns batches / coaches -> Coach records training -> Student sees attendance & performance
- **03:** Student selects own coach -> Coach confirms event association -> Admin checks eligibility & fees -> Race entry
- **04:** External entrant / coach scans venue QR -> Admin verifies event-only registration -> No automatic annual membership
- **05:** Authorized official records manual timing -> Admin verifies final results -> Rankings, medals, certificates & public results
- **06:** Super Admin sets policy / thresholds -> Admin handles routine approvals -> Critical cases escalate to Super Admin
- **07:** Verified payment -> Ledger & receipt -> Relevant portal updates and notifications
- **Cross-Cutting Controls:** Client-side PWA / IndexedDB for permitted offline attendance, timing and check-in; server revalidates sync; private records remain scoped; external coaches receive event-only access; no coach financial administration; financial approvals and final result publication are online-only.
