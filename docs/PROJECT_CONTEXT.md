# IRSSPL Project Context

- **Platform**: IRSSPL (Indian Rolling Speed Skating Premier League) Management Ecosystem
- **Architecture**: Modular Next.js App Router monorepo (`apps/public`, `apps/student`, `apps/coach`, `apps/admin`, `apps/superadmin`, plus consolidated Next.js routes under `apps/public/src/app/{student,coach,admin,superadmin}`) backed by a centralized Python FastAPI modular monolith (`services/api`), background outbox worker (`services/worker/worker.py`), PostgreSQL 16 + Alembic, Redis 7, and S3 / persistent local volume object storage.
- **Core Binding Amendments**:
  - `CR-01`: Multiple central Admin accounts with configurable permissions (`AccountPermission`) and optimistic version locking (`AdminTask`, `RefundRequest`, `TeamRoster`).
  - `CR-02`: Venue QR registration (`/spot-register`) strictly admits non-IRSSPL external entrants/coaches (`409` redirect for existing IRSSPL members; no auto annual membership).
  - `CR-03`: Bring-Your-Own-Coach (BYOC) links an athlete and accredited IRSSPL or verified external coach to a specific competition without changing primary academy affiliation.
- **Active Stakeholder Policy Overrides**:
  - Admin and Super Admin accounts sign in with email / User ID + password (`mfa_required = False`); optional TOTP MFA remains supported for Students and Coaches.
  - 12-digit Aadhaar card numbers are collected during registration using data minimization (`aadhaar_last4`, keyed SHA-256 `aadhaar_hash`, encrypted ref `aadhaar_encrypted_ref`), pending formal statutory legal sign-off before public launch.
- **Preserved Brand Assets**: 3D interactive landing experience in `apps/public/src/landing/` preserved untouched.


---

## 2026-12-15 — Admin Architecture & Pricing Governance Update

- Legacy unrestricted `IRSSPL-AD-000001` disabled (`INACTIVE`, permissions & sessions revoked); `IRSSPL-AD-000002`..`IRSSPL-AD-000005` bound to the 4 responsibility groups.
- All official pricing changes are versioned in `fee_plan_versions` and snapshotted onto `invoices.pricing_snapshot` at issuance so historical invoices remain immutable.
