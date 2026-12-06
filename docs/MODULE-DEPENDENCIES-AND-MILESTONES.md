# IRSSPL Module Dependencies & Development Milestones (Step 1 / M0)

---

## 1. Module Dependency Graph

```text
[FR-OPS: Config/Seed] ──▶ [FR-IAM: Auth, Roles, MFA, Admin Tasks]
                                 │
          ┌──────────────────────┼──────────────────────┐
          ▼                      ▼                      ▼
   [FR-REG: Onboarding]   [FR-ORG: Academies]    [FR-PRV: Privacy/Consent]
          │                      │
          └──────────┬───────────┘
                     ▼
             [FR-BIL: Fee Plans & Invoices] ──▶ [FR-MEM: Membership & Digital ID]
                     │                                 │
                     ▼                                 ▼
             [FR-FIN: Ledger & Refunds]        [FR-TRN: Training & Attendance]
                                                       │
                                                       ▼
                                               [FR-PER: Stopwatch & Analytics]
                                                       │
                     ┌─────────────────────────────────┴────────────────────────┐
                     ▼                                                          ▼
             [FR-LEA: Seasons & Rosters]                                [FR-SAFE: Medical/Safety]
                     │
                     ▼
             [FR-EVT: Competitions] ──▶ [FR-EXT: External QR] ──▶ [FR-BYC: Own Coach]
                     │
                     ▼
             [FR-RACE: Check-in & Official Timing] ──▶ [FR-RES: Results, Rankings, Certificates]
                     │
                     ▼
             [FR-COM: Public CMS & Notifications] ◀── [FR-SPN: Sponsorship]

Cross-cutting across FR-TRN, FR-PER, FR-RACE, FR-MEM: [FR-OFF: Offline PWA & Sync Queue]
```

---

## 2. Step-by-Step Delivery Plan (Aligned to Steps 1–7 & M0–M8)

| Step | PRD Milestone | Scope & Deliverables | Exit Gate |
| --- | --- | --- | --- |
| **Step 1** | **M0: Documentation & Planning** | PRD/SRS v1.1 saved; Architecture Blueprint; DB Architecture; Module Dependencies & Milestones; Development Checklist. | Approved M0 planning docs; open decisions logged. |
| **Step 2** | **M1: Project Foundation** | Monorepo (`apps/public`, `student`, `coach`, `admin`, `superadmin`, `packages/ui`, `packages/shared`, `services/api`), Next.js + TS + FastAPI + PostgreSQL + Alembic + Docker/env, **exact 3D landing page preserved**. | CI lint/build passes; API `/health` + DB migrations pass; landing page identical. |
| **Step 3** | **M1/M2: Auth & Authorization** | Google OAuth onboarding, permanent User ID + Argon2id password login, RBAC + ABAC + record-scope middleware, MFA for privileged roles, multiple central Admins (`ADMIN_TASK`). | Negative auth tests pass; concurrent Admin task claim commits once (`409` on stale). |
| **Step 4** | **M2: Public Website Integration** | Connect landing page CTAs without altering landing design; student & coach registration routes; login & membership routes; **external-only venue QR** entry (`FR-EXT`). | Landing page visually unchanged; members redirected from external QR; external entrants isolated. |
| **Step 5** | **M2–M6: Portal Development** | Build sequentially: (1) **Super Admin Portal**, (2) **Admin Portal**, (3) **Student / Parent Portal**, (4) **Coach Portal**, with paired FastAPI services & DB tables. | Each portal verified end-to-end with role isolation before starting the next. |
| **Step 6** | **M2–M6: Core Business Modules** | Complete remaining domain workflows: Membership/QR cards, Training/Attendance, Stopwatch/Analytics, Leagues/Rosters, Competitions/BYOC, Race Timing/Results/Certificates, Billing/Refunds/Ledger, Sponsors, Notifications, Offline Sync. | All `AC-*` acceptance scenarios passing (`T01`–`T14`). |
| **Step 7** | **M7/M8: Testing & Launch** | Functional, integration, security/pen-test, responsive, DB integrity, load (2,000 concurrent / 20k athletes), DR restore drill, controlled pilot, single public launch. | Zero critical defects; Super Admin & stakeholder launch sign-off. |

---

## 3. Open Decisions Register (PRD Section 9 — Track Before Dependent Steps)

| Topic | Required Before | Owner |
| --- | --- | --- |
| External participant credential lifetime, fees & late cutoffs | Step 4 / Step 6 (`FR-EXT`) | Business / Super Admin |
| Coach per-athlete limit & external coach proof/fee policy | Step 4 / Step 6 (`FR-BYC`) | Sporting Authority |
| Central Admin headcount, scopes & approval monetary limits | Step 3 / Step 5 (`FR-IAM`) | Super Admin |
| Dual coach-parent account policy & guardian MFA | Step 3 / Step 5 (`FR-REG`) | Product / Security |
| Category templates, age cutoffs, scoring & tie-break rules | Step 6 (`FR-EVT`, `FR-RES`) | Sporting Authority |
| Fee amounts, GST/tax rules & refund percentage thresholds | Step 6 (`FR-BIL`, `FR-FIN`) | Business / Accountant |
| Legal/safeguarding review (DPDP, Aadhaar minimization, child safety) | Step 7 (`FR-PRV`, `FR-SAFE`) | Legal Counsel |
| Cloud hosting provider, India region & monthly budget | Step 7 (`FR-OPS`) | Technical Lead |
