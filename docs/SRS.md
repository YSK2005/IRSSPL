# IRSSPL Software Requirements Specification (SRS Index)

- **Full Functional & Non-Functional Requirements (`FR-IAM` through `FR-OFF`, NFRs)**: Authoritative definitions live in [IRSSPL-PRD-SRS-v1.1.md](./IRSSPL-PRD-SRS-v1.1.md).
- **Implemented Functional Domains**:
  - `FR-IAM`: Permanent User IDs (`IRSSPL-ST-*`, `IRSSPL-CO-*`, `IRSSPL-AD-*`, `IRSSPL-SA-*`), Google OAuth verification (`google-auth`), Argon2id passwords, RBAC/ABAC middleware (`app/core/deps.py`), active session tracking & revocation, recovery token flow.
  - `FR-REG` & `FR-EXT`: Student/Coach registration with Aadhaar minimization, duplicate detection, guardian links, venue QR (`CR-02`), and event-scoped External Coach mode (`EXT-CO-*` / `EXTERNAL_EVENT`).
  - `FR-ORG` & `FR-MEM`: Academy transfers preserving User ID & history, payment-gated membership activation, HMAC-SHA256 signed QR cards with PDF/PNG export.
  - `FR-SAFE`, `FR-LEA`, `FR-EVT`, `FR-BYC`, `FR-RACE`, `FR-RES`: Encrypted medical profiles, safety incidents/safeguarding escalation, league trials & locked rosters, heats/bibs/check-in, isolated official timing, protests, versioned results, manual Admin qualification, rankings, and QR certificates.
  - `FR-BIL`, `FR-FIN`, `FR-SPN`: Payment intent idempotency, HMAC-verified webhooks, offline proof review, two-step refund approval & payout settlement execution, balanced double-entry ledger, financial period close/reopen, sponsorship exclusivity & deliverables.
  - `FR-COM`, `FR-PRV`, `FR-OFF`: CMS announcements, notifications, privacy consent/deletion with legal holds, `SyncOperation` idempotency (`ATTENDANCE`, `TIMING_SESSION`, `RACE_TIMING`, `EVENT_CHECKIN`) & conflict resolution.


---

## 2026-12-15 — Admin RBAC & Pricing Addendum

- Super Admin holds exclusive authority over `FeePlan` creation, updates, scheduling, publishing, taxes, and policies (`pricing.discounts_scholarships`, `pricing.late_payment`, `pricing.refund_policy`, `pricing.coach_compensation`).
- Issued invoices snapshot `fee_plan_id`, `pricing_version`, `tax_minor`, `discount_minor`, and `pricing_snapshot`.
- MFA is enforced for all accounts with `mfa_enabled=True`, including `ADMIN` and `SUPER_ADMIN`.
