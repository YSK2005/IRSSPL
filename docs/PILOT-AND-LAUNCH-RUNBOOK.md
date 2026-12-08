# IRSSPL Pilot, Disaster Recovery & Launch Runbook (`M7–M8`)

Aligned with `IRSSPL_Development_PRD_SRS_v1.1.md` Sections 7.2, 8.1, 8.2, and 9.

---

## 1. Disaster Recovery Runbook (RPO 15m / RTO 30m)

1. **Declare Incident & Freeze Unsafe Writes**
   - Super Admin / Technical Lead sets maintenance/read-only notice if database corruption or ransomware is suspected.
2. **Provision & Restore PostgreSQL (`pg_dump` / PITR)**
   - Restore latest encrypted snapshot from isolated off-host / cross-region bucket.
   - Run `alembic upgrade head` against restored database to guarantee schema revision parity.
3. **Integrity & Financial Reconciliation**
   - Run `scripts/backup_restore_drill.py` verification queries:
     - `SUM(ledger_entries.amount_minor WHERE DEBIT) == SUM(ledger_entries.amount_minor WHERE CREDIT)`
     - Check active `Membership`, `DigitalCard`, `PaymentTransaction`, and latest `RaceResult` versions.
4. **Reconcile Offline Venue Queues**
   - Coaches and race officials trigger **Flush Offline Queue to Server** (`POST /api/v1/sync/operations`).
   - Admins review any `CONFLICT` records in Admin Portal (`UNIQUE(account_id, idempotency_key)` prevents duplicates).
5. **Resume & Post-Incident Review**
   - Verify `/api/v1/health` reports `database: connected`, smoke-test logins, and log Root Cause Analysis (RCA).

---

## 2. Test Traceability Matrix (`T01–T14`)

| Test ID | Scenario | Automated / Script Coverage |
| --- | --- | --- |
| `T01` | Adult vs minor onboarding & guardian checks | `test_public_step4.py`, `test_google_aadhaar_reg_login.py` |
| `T02` | Two Admins claiming same task (`409` conflict) | `test_iam.py`, `test_step7_load_dr_security.py` |
| `T03` | Existing member scans external QR (`409` redirect) | `test_public_step4.py`, `test_e2e_t01_t14.py` |
| `T04–T07` | External entrant, BYOC event scoping & expired QR | `test_evt_res_step6_3.py`, `test_e2e_t01_t14.py` |
| `T08` | Repeated gateway webhook & concurrent over-refund lock | `test_bil_fin_spn_step6_4.py`, `test_e2e_t01_t14.py` |
| `T09` | Offline check-in/timing dedupe & conflict review | `test_com_prv_off_step6_5.py` + `IndexedDB` Coach PWA |
| `T10` | Result correction recalculates rankings & reissues cert | `test_evt_res_step6_3.py` |
| `T11` | Consent withdrawal & legal hold blocking deletion | `test_com_prv_off_step6_5.py`, `test_e2e_t01_t14.py` |
| `T12` | Unauthorized API/file/export denied + privileged MFA | `test_iam.py`, `test_phase1_phase2_ops.py`, `test_step7_load_dr_security.py` |
| `T13` | Concurrent burst, rate limits, load RPS & DR restore | `test_step7_load_dr_security.py`, `scripts/load_test.py`, `scripts/backup_restore_drill.py` |
| `T14` | Controlled multi-academy pilot (`M7` exit gate) | Run `scripts/verify_postgres_redis.ps1` + live pilot sign-off |

---

## 3. Section 9 Open Business & Legal Sign-Off Register (Pre-Launch Gate)

| Topic | Owner | Status Before `M8` Public Release |
| --- | --- | --- |
| External participant credential TTL, fees & cutoffs | Super Admin / Business | Pending stakeholder value lock |
| Coaches per entrant & external coach proof policy | Sporting Authority | Pending policy lock |
| Multiple central Admin headcount & approval limits | Super Admin | Pending operational roster |
| Dual Coach-Guardian identity & guardian MFA policy | Product / Security | Pending policy decision |
| Fee table, GST treatment & refund thresholds | Business / Accountant | Pending finance review |
| DPDP Act, Aadhaar minimization & child safeguarding review | Legal Counsel | Pending independent legal review |
| India cloud region (`ap-south-1` / Mumbai) & budget | Technical Lead | Pending hosting provisioning |
| Multi-academy pilot acceptance sign-off | Pilot Academies & Super Admin | Pending live pilot |
