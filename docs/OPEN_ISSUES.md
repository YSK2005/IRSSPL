# IRSSPL Open Issues & Launch Gates

All code-level P1/P2 findings from `SOFTWARE-REVIEW-2026-12-10.txt` are closed. The following operational and external governance items remain before public `M8` launch:

1. **Live Production Secrets & Third-Party Keys**: Configure `GOOGLE_CLIENT_ID`, `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`, SMTP credentials, and S3 bucket/endpoint/credentials in production `.env` (never committed).
2. **Statutory & Business Configuration Sign-off (`Section 20`)**:
   - Legal review of Aadhaar identity verification policy under applicable Indian statutes.
   - Finalize fee amounts, GST treatment, refund percentages, approval thresholds, scoring rulebooks, and retention periods via Super Admin Settings.
   - Re-confirm whether Admin/Super Admin no-TOTP policy (`DEC-02`) should remain or transition to mandatory MFA before production pilot.
3. **High-Scale Validation (`NFR-01`) & Browser QA**:
   - Run 20,000-athlete / 2,000-concurrent-user load test against target managed PostgreSQL + Redis infrastructure.
   - Complete interactive desktop/mobile browser & accessibility QA across all portals and offline Service Worker reload scenarios.
   - Conduct independent third-party penetration test prior to pilot sign-off.
