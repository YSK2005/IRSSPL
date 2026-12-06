# IRSSPL Development PRD/SRS v1.1

**PRODUCT REQUIREMENTS / SOFTWARE REQUIREMENTS SPECIFICATION**  
**IRSSPL — Indian Roller Speed Skating Premier League**  
*Development specification • Approved requirements baseline v1.1*

| Scope | Approved baseline |
| --- | --- |
| Product | Centrally owned skating academies, training, league and competition operations |
| Applications | 1 public website + 4 authenticated portals |
| Governance | Multiple central Admins under Super Admin |
| Latest revision | External-only venue QR competition entry; student-selected IRSSPL or verified external coach |
| Launch | Maharashtra; one complete public release following acceptance |
| Architecture | Next.js monorepo • FastAPI modular monolith • PostgreSQL |
| Status | Requirements approved; implementation design is proposed where noted |

Prepared for project development, estimation, design reviews and acceptance testing. This document does not certify legal compliance, final engineering design, or tested production capacity.

Source: approved v1.0 requirements register (Q01–Q96), followed by the requester’s v1.1 amendments and later QR restriction.

---

## 1. Document control and scope

| Field | Specification |
| --- | --- |
| Version | v1.1 development specification; incorporates latest user clarification after v1.1 approval. |
| Authority | Requester approved all 96 decisions and three amendments. Later clarification limits on-the-spot QR to external competition participants. |
| Requirements | Approved scope and source traceability in Appendix A. FR identifiers are new development mapping labels. |
| Design guidance | API paths, entity columns, state machines, controls, page inventory and tests are proposed implementation specifications requiring review; not newly approved business rules. |
| Change process | Log request, impact, affected requirements, security/data changes, estimate, acceptance tests and approval. Update versioned SRS and code. |
| Source hierarchy | Latest explicit user change overrides conflicting v1.0 or earlier v1.1 text. Otherwise preserve Q01–Q96. |

### 1.1 Binding change register

| ID | Previous scope | Current requirement |
| --- | --- | --- |
| CR-01 | One central Admin | Multiple central Admins share one portal. Super Admin allocates permissions and duties; no separate academy-specific Admin hierarchy. |
| CR-02 | Earlier proposal: QR at academies and competitions | On-the-spot QR is exclusively for non-IRSSPL competition entrants and accompanying external coaches. Existing members use normal account-based competition registration. Regular academy membership uses standard online onboarding. |
| CR-03 | Assigned academy coach model | Student brings own IRSSPL or verified external coach for competition. Association is event-specific; no change to primary academy or grant of broad academy access. |

### 1.2 Business boundaries

- IRSSPL directly owns academies; geographic fields enable filters and competition eligibility without state/district administrative layers.
- Mandatory annual student membership includes registration; annual IRSSPL coach membership, monthly training, personal coaching, competition, camp/workshop, sponsor and optional physical card fees. Guardian account is free.
- External event records do not automatically establish an annual membership or grant full portal access. Exact event fee/credential policy and late registration cutoffs remain open.
- No independent academy ownership, commercial franchises, auctions or drafts. National operations, automatic RFID/electronic timing, photo-finish and sponsor portal are future scope; WhatsApp optional.
- No legacy migration required. All mandatory modules must be ready at one public launch; internal incremental development and pilot are allowed.

---

## 2. User categories and authorization

Five categories; Public is unauthenticated, four independent authenticated applications. External coach is a scoped Coach category, not a sixth portal.

### 2.1 Public Visitor — Public website
Browse approved home, about, academies, events, schedules, results, rankings, sponsors, rules, policy pages and contact. Initiate normal online student/coach application; use external event QR only if eligible. Check public digital ID/certificate authenticity without personal medical details.
- **Access boundary:** No private athlete data, coach notes, finance, sensitive verification documents or administrative write access.
- **Proposed screen inventory:** Public home; academy directory; academy detail; events list/detail; public results/rankings; rulebook; sponsor; verification; registration; support; policy.

### 2.2 Student / Parent — Student portal
Adult manages own profile; verified guardian manages linked children, each separate athlete ID. Membership/renewal/card; preferred academy/batch/coach; attendance, training/performance; competition entry with own coach; schedules, outcomes, certificates; own/linked payments/refunds; consent and medical updates.
- **Access boundary:** Access only own or verified linked records. No other student data, official timing approval or unrestricted historical editing. Minor access and guardian transitions must follow safeguarding policy.
- **Proposed screen inventory:** Dashboard; child switcher; profile; membership; card; training schedule; attendance/leave; analytics; coach choice; competitions; coach linking; entry status; results; achievements; bills/receipts/refunds; consent/privacy/support.

### 2.3 Coach — Coach portal
IRSSPL coaches: verified registration and annual membership; assigned academies/batches/athletes; plans, attendance, leave, multi-athlete timing, assessments, reports, trials and nominations. External coach: verify identity/safeguarding and event accreditation; confirm association, view linked event schedule/results, check in.
- **Access boundary:** No general finance, registration approval, unrelated records or unrestricted medical data. External event access cannot grant academy/batch authority; expiry/revocation required.
- **Proposed screen inventory:** Dashboard; profile/verification; membership; assignments; batch/session; attendance; stopwatch; athletes/performance; goals; trials/rosters; competitions; association requests; check-in; own invoices; safeguarding/support.

### 2.4 Admin — Admin portal
Multiple central accounts, each assigned tasks and permissions. Verify registration, guardians, coaches and external entrants; manage academy operations, assignments, memberships and routine finance; generate external event QR; schedule competitions, officials, check-in and results; routine sponsor/incident/approval work.
- **Access boundary:** No academy creation, role policy changes or critical corrections/refunds beyond delegated limits. Enforce task ownership/record scope, MFA, concurrency protection and audit.
- **Proposed screen inventory:** Dashboard; task queue; verification; guardian links; academy/batch; membership; finance/refunds; events/QR/entry/coach accreditation; race schedule; officials; timing/results/protests; sponsors; notifications; reports; privacy/incident queues.

### 2.5 Super Admin — Super Admin portal
Create academies and Admin accounts; manage permissions, fees, rulebooks, scoring, event categories, templates, major events, critical refunds/results/appeals, security and compliance. Approve configuration, infrastructure expenditure, launch and major changes.
- **Access boundary:** All access still subject to least privilege, sensitive access audit, legal safeguards and explicit critical approval workflows. No bypass of payment or official history integrity.
- **Proposed screen inventory:** Organization dashboard; Admin accounts/permissions/tasks; academies; master settings; fee rules; rulebook/scoring; sponsor approvals; critical approval inbox; financial/operational reports; security/audit; retention/policies; integration settings; monitoring; setup wizard.

### 2.6 Permission matrix (implementation baseline)

| Action | Public | Student/parent | Coach | Admin | Super Admin |
| --- | --- | --- | --- | --- | --- |
| Public information | Read | Read | Read | Read | Read |
| Own/linked profile | Apply | Own/linked | Own / assigned | Scoped | Scoped |
| Academy creation | — | — | — | — | Approve |
| Batches / training | — | View/request | Assigned | Delegated | Configure |
| Registration review | — | Submit | Submit | Delegated | Oversight |
| External QR creation | — | — | — | Delegated | Configure |
| External entry / coach link | Apply | Own | Own/event | Verify | Policy |
| Attendance / training timing | — | View | Assigned | Delegated | Oversight |
| Official timing | — | — | If appointed | If appointed | If appointed |
| Result publication | Read | Read | Read | Verify | Critical correction |
| Finance / refunds | — | Own | Own fees | Limits | Critical |
| Sponsor agreements | Enquiry | — | Refer | Prepare | Approve |
| Permission changes | — | — | — | — | Manage |
| Medical / incident | — | Own/linked | Need-to-know | Need-to-know | Need-to-know |
| Audit / security | — | Own sessions | Own sessions | Scoped | Oversight |

“Delegated” requires explicit permission and record scope. Public users have no account. The one-primary-role rule remains; dual coach/guardian account design is open.

---

## 3. Functional specification and acceptance criteria

### 3.01 FR-IAM | Identity, accounts and Admin task allocation
- **Traceability:** Q13–Q24, Q67–Q70, CR-01
- **FR-IAM-01:** Google for new registrations; collect mobile without OTP (mark unverified); permanent user ID after approval; user-defined password; recovery with verified Google identity; MFA mandatory for privileged roles, optional for students/coaches; configurable permissions and scoped Admin tasks; record task claim/transfer, actor and approval reason.
- **FR-IAM-02:** Draft → submitted → correction required / pending → approved or rejected → password setup → active limited; suspended/revoked separately.
- **FR-IAM-03:** One primary role per account; immutable public IDs; duplicate identity flags require human review; Admin/Super Admin provisioned securely; never infer authorization from subdomain. Claim/update tasks atomically; reject stale versions and duplicate approvals.
- **AC-IAM:** New applicant blocked from member API; unapproved account blocked; concurrent Admin A/B approval commits exactly once; revoked permissions invalidate access; MFA required for privileged login.
- **Interface Blueprint:** Screens: Login, Google callback, registration, recovery, sessions, task queue, permission editor. APIs: `POST /auth/google/onboard`, `POST /auth/login`, `POST /auth/mfa/verify`, `POST /auth/recover`, `GET /me`, `POST /admin/tasks/{id}/claim`, `POST /admin/accounts`, `PUT /admin/accounts/{id}/permissions`. Entities: `PERSON, ACCOUNT, ROLE, PERMISSION, ACCOUNT_PERMISSION, ADMIN_TASK, IDENTITY_CHECK, AUDIT_LOG`.

### 3.02 FR-REG | Student, guardian and coach onboarding
- **Traceability:** Q19–Q24, Q67–Q72, CR-02
- **FR-REG-01:** Student fields (name, DOB, gender, blood group, photo, Google email, mobile, address/PIN, academy preference, Quad/Inline, skill, emergency contact, medical/allergy, fitness, consent; optional experience/achievements/cert/media consent). Coach fields (experience, specialty, education, certs/proof, prior academy, achievements, references, CV, preferred academy, background/safeguarding). Guardian relationship verification, multiple children, separate IDs, adulthood transition.
- **FR-REG-02:** Draft → submitted → verification → correction / rejection / approval → limited account. Guardian link pending → verified → revoked.
- **FR-REG-03:** Validate required fields/dates; age policy; guardian consent for minors; no unnecessary raw Aadhaar; restricted documents; Google identity not legal identity proof.
- **AC-REG:** Minor without verified consent blocked; adult owns profile; two children independent; duplicate flags prevent accidental merge; coach background verified before assigned access.

### 3.03 FR-MEM | Membership and digital identity
- **Traceability:** Q25–Q30, Q55–Q59
- **FR-MEM-01:** Annual paid student membership (registration included) and annual IRSSPL coach membership; manual renewal/reminders; verified full payment activates benefits. Digital card (logo/photo/name/ID/category/academy/skate type/issue-expiry/signature/QR/DOB/blood group); PDF/PNG, offline access, renew/revoke, optional physical cards.
- **FR-MEM-02:** Pending payment → active → expired / suspended / revoked; credential issued → active → revoked/expired.
- **FR-MEM-03:** Account and membership separate; no activation on unverified payment; guardian free; permanent ID persists; public QR limited authenticity/validity (excludes DOB/blood group); signed offline token and stale-revocation warning. External event accreditation does not activate membership.

### 3.04 FR-ORG | Academies, batches, coaches and transfers
- **Traceability:** Q07–Q12, Q31, Q39, CR-01
- **FR-ORG-01:** Super Admin creates academies; central Admins operate. Locations, schedules, batch capacity, grouping, recurring sessions, multiple coaches, substitutes. One primary academy per enrolled athlete; approved other training access; transfers with releasing/receiving checks.
- **FR-ORG-03:** No state/district hierarchy; capacity/conflict checks; event-only athlete may have no primary academy; transfer preserves history and ID.

### 3.05 FR-TRN | Training, attendance and leave
- **Traceability:** Q31–Q32, Q36, Q78
- **FR-TRN-01:** Training plans, individual/batch sessions, cancel/reschedule, QR/manual check-in/out, duplicate prevention, offline queue, audited correction, leave request/approval, percentage reports, guardian notices.

### 3.06 FR-PER | Stopwatch, lap timing and performance
- **Traceability:** Q33–Q35, Q47, Q78
- **FR-PER-01:** Individual/multi-athlete stopwatch; common/individual starts; laps; configurable distance; centisecond display; autosave/recovery offline. Monotonic elapsed timing; training and official records isolated.

### 3.07 FR-SAFE | Safety, medical and safeguarding
- **Traceability:** Q36, Q67–Q72
- **FR-SAFE-01:** Restricted medical/allergy/emergency; safety checklist; incident report, first aid, restriction/clearance, emergency guardian alert, confidential safeguarding escalation.

### 3.08 FR-LEA | League seasons, teams and rosters
- **Traceability:** Q37–Q42, Q49–Q53
- **FR-LEA-01:** Seasons, individual and academy-based leagues, teams, trials, nominations, guardian confirmation, Admin roster approval/lock, replacement history. No auction/draft.

### 3.09 FR-EVT | Competition setup and scheduling
- **Traceability:** Q43–Q46, Q49–Q53
- **FR-EVT-01:** Ordinary (Admin) & major (Super Admin) events; versioned rulebooks & category templates; heat/semi/final/elimination/points; seeding, conflict detection, public schedule, offline cache.

### 3.10 FR-EXT | External-only venue QR competition registration
- **Traceability:** CR-02, Q19–Q24, Q43–Q46, Q67–Q72
- **FR-EXT-01:** Admin creates event-scoped QR for external athlete or accompanying external coach. Existing members redirected to normal login/entry. Event-only participant/accreditation record; no automatic annual membership.

### 3.11 FR-BYC | Bring-your-own-coach and event entry
- **Traceability:** CR-03, Q39–Q46
- **FR-BYC-01:** Student selects own IRSSPL or verified external coach for an event; coach confirms; Admin verifies; same-event association enforced; no primary academy change.

### 3.12 FR-RACE | Competition check-in and official timing
- **Traceability:** Q45–Q48, Q53, Q78
- **FR-RACE-01:** Unique event bib + printable QR; check-in for athlete & coach; appointed officials; manual official timing primary + stopwatch support; DNS/DNF/DSQ, penalties, restart/cancel.

### 3.13 FR-RES | Rulebook, results, qualification and achievements
- **Traceability:** Q48–Q54
- **FR-RES-01:** Versioned rulebooks/scoring/tie-breaks; automatic proposed qualification + manual Admin confirmation; provisional/final results; protests/appeals; recalculation, medals & QR certificates.

### 3.14 FR-BIL | Fee rules, invoices, payment and entitlement
- **Traceability:** Q04, Q25–Q27, Q55–Q58
- **FR-BIL-01:** Fee categories, invoices, discounts, late fee, tax, PDF receipts; UPI/QR, cards, net banking, wallets, cash/bank with proof; decimal/minor-unit math; webhook signature & idempotency.

### 3.15 FR-FIN | Refunds, finance and reporting
- **Traceability:** Q56, Q58–Q60
- **FR-FIN-01:** Full/partial refunds within captured amount; append-only central ledger with academy/batch/coach/event dimensions; expenses, compensation, budgets, reconciliation, period close/reopen.

### 3.16 FR-SPN | Sponsorship and advertising
- **Traceability:** Q61–Q66
- **FR-SPN-01:** Central CRM, monetary/in-kind packages, exclusivity checks, versioned agreements, Super Admin approval, deliverables & aggregate reporting; no targeted ads to minors; no sponsor portal at launch.

### 3.17 FR-COM | Notifications, public content and analytics
- **Traceability:** Q01, Q34, Q43, Q50, Q60, Q65–Q66
- **FR-COM-01:** Public CMS, in-app/email/web push notifications, role-scoped analytics & PDF/Excel exports.

### 3.18 FR-PRV | Privacy, policies and compliance
- **Traceability:** Q67–Q72
- **FR-PRV-01:** Data minimization, separate restricted docs/medical, versioned policies/consents, access/deletion requests, legal holds, retention & audit.

### 3.19 FR-OFF | Offline-first synchronization
- **Traceability:** Q30, Q32–Q33, Q46–Q47, Q78
- **FR-OFF-01:** PWA shell, IndexedDB scoped cache & sync queue (attendance, stopwatch, official timing, check-in, card/QR), unique op IDs, conflict review, online-only payments/final publication.

### 3.20 FR-OPS | Configuration, audit and platform operations
- **Traceability:** Q69–Q70, Q73–Q90
- **FR-OPS-01:** Guided initialization, master config versioning, monitoring, CI/CD, backup/DR, synthetic staging seeds, audit trail.

---

## 4. Master system architecture & 4A. Critical workflows

- **Applications:** `irsspl.in` (Public), `student.irsspl.in` (Student/Parent), `coach.irsspl.in` (Coach), `admin.irsspl.in` (Admin), `superadmin.irsspl.in` (Super Admin), `api.irsspl.in` (Central FastAPI).
- **Ten-Layer Stack:** User categories & portals → Next.js App Router + TypeScript + Tailwind + shadcn/ui + React Hook Form/Zod + TanStack Query + Recharts → Shared auth/API/PWA/IndexedDB packages → FastAPI modular monolith (SQLAlchemy, Alembic, Celery, SSE/WS) → PostgreSQL + Redis + S3-compatible storage → OAuth/Payment/Push/QR/Cloudflare → Security/Compliance → Managed Cloud/Docker/GitHub Actions → QA/Pilot → Future Expansion.
- **Workflow 4A.1:** Regular member uses online onboarding/account login; External participant uses event-only venue QR (`REGISTRATION_QR`) with no automatic annual membership. Both pass coach confirmation, verification, fee/eligibility, bib/check-in, and official result gates.
- **Workflow 4A.2:** Super Admin provisions central Admins → Admin claims `ADMIN_TASK` atomically → routine commit or escalate to Super Admin.
- **Workflow 4A.3:** Verified payment webhook/proof → ledger → entitlement; Official timing → provisional → verification/protest → final version → standings/certificates.

---

## 5. Logical database design & 6. API standards

- **16 Domain Schemas:** Identity (`PERSON, ROLE, ACCOUNT, PERMISSION, ACCOUNT_PERMISSION, ADMIN_TASK, ATHLETE, COACH, GUARDIAN_LINK, IDENTITY_CHECK`), Organization (`ACADEMY, BATCH, ENROLLMENT, COACH_ASSIGNMENT, PERSONAL_COACHING, ACADEMY_TRANSFER`), Membership (`MEMBERSHIP, DIGITAL_CARD`), Training (`TRAINING_SESSION, ATTENDANCE, LEAVE_REQUEST, TIMING_SESSION, LAP, ASSESSMENT`), League (`SEASON, TEAM, TEAM_ROSTER`), Competition (`RULEBOOK_VERSION, COMPETITION, CATEGORY, EVENT_CATEGORY, REGISTRATION_QR, EVENT_ENTRY, EVENT_COACH, ENTRY_COACH, EVENT_CHECKIN, RACE, RACE_ENTRY, OFFICIAL_ASSIGNMENT, RACE_TIMING`), Scoring (`RACE_RESULT, PENALTY, PROTEST, QUALIFICATION, RANKING`), Achievements (`AWARD, CERTIFICATE`), Billing (`FEE_PLAN, INVOICE, INVOICE_LINE, PAYMENT, REFUND`), Finance (`LEDGER_ENTRY, EXPENSE`), Sponsorship (`SPONSOR, SPONSOR_PACKAGE, SPONSOR_CONTRACT, SPONSOR_RECEIPT, DELIVERABLE`), Safeguarding (`MEDICAL_PROFILE, SAFETY_INCIDENT`), Compliance (`POLICY_VERSION, CONSENT, PRIVACY_REQUEST`), Communication (`NOTIFICATION`), Audit (`AUDIT_LOG`), Sync (`SYNC_OPERATION`).
- **API Standards (`/api/v1`):** HTTPS, JSON, ISO 8601 UTC, UUIDs, minor-unit/DECIMAL money, `Idempotency-Key` on mutations, `If-Match`/version on approvals/results, standard error envelope (`code, message, field_errors, trace_id`), signed upload intents, raw-body webhook signature validation.

---

## 7. Non-functional requirements & 8. Delivery plan & 9. Open decisions

- **Targets:** 20–50 academies, 20,000 athletes, 2,000 peak concurrent users (`NFR-01`); 99.9% availability objective (`NFR-02`); RPO 15m / RTO 30m / 30-day backups (`NFR-03`); responsive accessible multilingual PWA (`NFR-04`); zero-trust controls (`NFR-05`); offline sync (`NFR-06`).
- **Milestones:** `M0` Requirements/Design → `M1` Foundation → `M2` Core Membership → `M3` Training → `M4` Competition → `M5` Results → `M6` Business/Support → `M7` Integration & Pilot → `M8` Launch & Operations.
- **Open Decisions (Section 9):** External participant credential/fee policy, coach association limits, Admin headcount/approval thresholds, dual-role coach-parent handling, sporting rulebook/cutoffs, GST/tax/refund percentages, legal/safeguarding counsel review, cloud provider/budget, offline device caps.

---

## Appendix A (Q01–Q96) & Appendix B (Traceability)

All 96 approved requirements (`Q01–Q96`) from `IRSSPL_Detailed_Requirements_Baseline_v1.0.pdf` with `CR-01`, `CR-02`, and `CR-03` applied map 1-to-1 to `FR-IAM` through `FR-OPS` and milestones `M1`–`M7` as recorded in the v1.1 baseline.
