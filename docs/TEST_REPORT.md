# IRSSPL Automated Test Report

Last verified: 2026-12-11 (Milestone D Complete, Local Workspace)

## 1. Backend Test Suite (`services/api`)
- **Command**: `alembic upgrade head` (against clean SQLite check DB) followed by `.\.venv\Scripts\python.exe -m pytest -v`
- **Database / Adapters Scope**: In-memory SQLite (`StaticPool`) dependency override for FastAPI `TestClient` tests; Alembic schema upgrade verified against clean SQLite database (`alembic upgrade head`); Redis rate limiter & S3 adapters verified via injected `_FakeRedis` and `_FakeS3Client` test doubles in `test_milestone_c_infra.py`.
- **Result**: **22 passed, 6 warnings in 35.29s** (`exit code 0`):
  - `tests/test_admin_step5_2.py::test_step5_2_admin_portal_operations`
  - `tests/test_bil_fin_spn_step6_4.py::test_step6_4_billing_webhooks_refunds_ledger_period_close_and_sponsors`
  - `tests/test_coach_step5_4.py::test_step5_4_coach_portal_flows`
  - `tests/test_com_prv_off_step6_5.py::test_step6_5_cms_notifications_privacy_legal_holds_and_offline_sync`
  - `tests/test_e2e_t01_t14.py::test_alembic_upgrade_head_creates_all_tables`
  - `tests/test_e2e_t01_t14.py::test_e2e_cross_portal_t01_to_t12_journey`
  - `tests/test_evt_res_step6_3.py::test_step6_3_events_byoc_official_timing_protests_rankings_and_certs`
  - `tests/test_google_aadhaar_reg_login.py::test_google_login_aadhaar_instant_credentials_and_card_download`
  - `tests/test_health.py::test_health_endpoint_returns_ok`
  - `tests/test_iam.py::test_ac_iam_full_onboarding_mfa_concurrency_and_revocation`
  - `tests/test_milestone_a_security.py::test_milestone_a_security_and_functional_hardening`
  - `tests/test_milestone_b_flows.py::test_milestone_b_recovery_sessions_and_external_coach_restricted_mode`
  - `tests/test_milestone_c_infra.py::test_milestone_c_redis_rate_limiter_s3_storage_and_worker`
  - `tests/test_milestone_d_remaining.py::test_milestone_d_certificates_sse_public_coaches_admin_retention_and_coach_ops`
  - `tests/test_org_mem_step6_1.py::test_step6_1_org_transfers_and_payment_gated_membership_cards`
  - `tests/test_phase1_phase2_ops.py::test_phase1_and_phase2_files_support_public_catalog_rate_limit_and_worker`
  - `tests/test_public_step4.py::test_step4_registration_external_qr_and_public_verify`
  - `tests/test_safe_lea_step6_2.py::test_step6_2_safety_medical_safeguarding_and_league_rosters`
  - `tests/test_step7_load_dr_security.py::test_step7_security_headers_default_deny_and_load_throughput`
  - `tests/test_step7_load_dr_security.py::test_step7_disaster_recovery_backup_and_restore_drill`
  - `tests/test_student_step5_3.py::test_step5_3_student_guardian_scope_and_portal_flows`
  - `tests/test_superadmin_step5_1.py::test_step5_1_superadmin_governance_flow`

## 2. Frontend Workspace Verification (`npm` workspaces)
- **Lint (`npm run lint`)**: **Exited 0** (`oxlint`: 0 errors, 39 warnings across 74 files).
- **TypeScript (`npm run typecheck`)**: **Exited 0** across all 7 workspaces (`@irsspl/admin`, `@irsspl/coach`, `@irsspl/public`, `@irsspl/student`, `@irsspl/superadmin`, `@irsspl/shared`, `@irsspl/ui`).
- **Next.js Production Builds (`npm run build:all`)**: **Exited 0** across all 5 apps (including all 24 App Router entries under `@irsspl/public` with `/about`, `/coaches`, and `/contact`).

## 3. Pending External / Production Verification (`M8`)
- High-concurrency (`2,000` concurrent users / `20,000` athletes) PostgreSQL 16 + Redis 7 live load test.
- Live Google OAuth Client ID, Razorpay live/sandbox webhook keys, SMTP delivery, and live S3 bucket integration test.
- Interactive desktop/mobile browser & offline reload E2E run and external security penetration test.


---

## 2026-12-15 — Admin Architecture, RBAC & Versioned Pricing Verification

- **Backend (`pytest -v` in `services/api`)**: **23 passed, 7 warnings**
  - Includes new suite `tests/test_admin_architecture_security.py::test_four_admin_groups_rbac_mfa_task_routing_and_invoice_snapshots` verifying:
    - Mandatory MFA enforcement on Super Admin / Admin when `mfa_enabled=True`
    - 4 default responsibility group assignments & immediate session revocation (`401`) on group/permission change
    - Ordinary Admins blocked (`403`) from price & permission modification and cross-department endpoints
    - Dynamic task routing to Admin 3 (`PAYMENT_VERIFICATION`)
    - Versioned `FeePlan` (`v1` -> `v2`) with immutable `Invoice` pricing snapshot (`354000` paise preserved after `FeePlan` increases to `400000`)
- **Frontend Typecheck (`npm run typecheck`)**: Passed across all 7 workspaces (`@irsspl/admin`, `@irsspl/coach`, `@irsspl/public`, `@irsspl/student`, `@irsspl/superadmin`, `@irsspl/shared`, `@irsspl/ui`).
- **Production Build (`npm --workspace=@irsspl/public run build`)**: Passed (24/24 Next.js routes built).


### Connected Registration, Payment & Assignment E2E Verification
- **Suite**: `tests/test_connected_reg_payment_assignment.py::test_connected_student_coach_registration_payment_verification_and_assignment`
- **Backend Result**: **24 passed, 7 warnings in 20.59s**
- **Verified Flow**:
  - `GET /api/v1/registrations/aadhaar/status` (`available: false`, no simulated Aadhaar verification)
  - `POST /api/v1/registrations/google/check` duplicate prevention & `/login` redirect
  - Student & Coach registration with `identity_verification_status="SKIPPED"`, instant `ACTIVE_LIMITED` JWT, permanent `IRSSPL-ST-XXXXXX` / `IRSSPL-CO-XXXXXX` ID, Super Admin `FeePlan`-priced invoice, and Admin 1 review task
  - Offline payment submission -> Admin 4 verification queue (`/api/v1/payments/verification-queue`) -> Admin 4 verification -> automatic Membership activation + balanced ledger entry + Admin 1 assignment task
  - Admin 1 `/api/v1/org/assignment-overview`, Coach batch assignment, and Student batch enrollment with cross-portal notifications
