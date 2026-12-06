# IRSSPL Platform Development Checklist

Last updated: Step 5.4 — Coach Portal (Step 5 Complete)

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
- [ ] Registration, identity checks & guardian verification (`FR-REG`)
- [ ] Academy, batch, personal coaching & transfer workflows (`FR-ORG`)
- [ ] Annual membership, payment-gated entitlement & signed QR digital cards (`FR-MEM`)
- [ ] Training plans, QR/manual attendance & leave approvals (`FR-TRN`)
- [ ] Monotonic stopwatch, multi-athlete lap timing & performance charts (`FR-PER`)
- [ ] Medical profiles, pre-session safety checklists & incident escalation (`FR-SAFE`)
- [ ] League seasons, teams, trials, nominations & locked rosters (`FR-LEA`)
- [ ] Competition setup, category templates, heats/seeding & conflict detection (`FR-EVT`)
- [ ] External-only venue QR registration (`FR-EXT`) & Bring-Your-Own-Coach association (`FR-BYC`)
- [ ] Bibs, check-in & manual official race timing (`FR-RACE`)
- [ ] Rulebook scoring, manual qualification confirmation, protests, rankings & QR certificates (`FR-RES`)
- [ ] Fee plans, invoices, UPI/gateway webhooks, offline proof & idempotent entitlements (`FR-BIL`)
- [ ] Refunds, append-only central ledger, expenses & period close (`FR-FIN`)
- [ ] Sponsorship CRM, packages, exclusivity, agreements & aggregate reports (`FR-SPN`)
- [ ] Public CMS, multi-channel notifications & PDF/Excel exports (`FR-COM`)
- [ ] Privacy/consent versioning, deletion requests & legal holds (`FR-PRV`)
- [ ] PWA IndexedDB offline sync queue & conflict resolution (`FR-OFF`)

---

## Step 7 — Testing and Deployment (`M7–M8`)
- [ ] Unit, API contract & cross-portal E2E tests (`T01–T14`)
- [ ] Security, negative-auth, MFA, webhook replay & penetration testing
- [ ] Responsive & accessibility testing (desktop, tablet, mobile, keyboard, reduced motion)
- [ ] Database integrity, concurrency & RPO (15m) / RTO (30m) restore drills
- [ ] Load & scalability testing (20–50 academies, 20k athletes, 2,000 concurrent users)
- [ ] Controlled multi-academy pilot & stakeholder sign-off
- [ ] Single complete public production release (`M8`)
