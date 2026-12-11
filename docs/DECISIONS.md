# IRSSPL Architectural & Stakeholder Decisions

| ID | Decision | Rationale / Status |
| --- | --- | --- |
| **DEC-01** | Keep 3D landing page in `apps/public/src/landing/` visually unchanged | Explicitly mandated across PRD & stakeholder prompts; only CTA links wired. |
| **DEC-02** | Admin & Super Admin log in with Email / User ID + password without TOTP MFA (`mfa_required = False`) | Applied per explicit stakeholder override (`P1-03`); optional TOTP MFA remains enabled for Students and Coaches. Requires formal sign-off if organization policy later restores mandatory Admin MFA. |
| **DEC-03** | Retain 12-digit Aadhaar collection with last-4 masking, keyed SHA-256 hash, and encrypted ref | Applied per explicit stakeholder requirement; plaintext Aadhaar is never returned or logged in public/QR APIs. Formal legal counsel sign-off remains tracked in `OPEN_ISSUES.md`. |
| **DEC-04** | Separate refund approval (`/refunds/{id}/decision`) from payout execution (`/refunds/{id}/execute`) | Prevents ledger settlement & `SUCCEEDED` state before actual payout execution reference is recorded (`P1-08`). |
| **DEC-05** | Distributed Redis rate limiting & S3 object storage with automatic local fallback | Supports horizontal scaling in production while keeping offline/CI SQLite test suites fast and dependency-free. |
| **DEC-06** | Inline responsive SVG `PerformanceTrendChart` in `@irsspl/ui` | Avoids React 19 / SSR hydration issues and external chart library bundle bloat while rendering crisp analytics trends. |
