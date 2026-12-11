# IRSSPL Development Roadmap (`M0–M8`)

See [MODULE-DEPENDENCIES-AND-MILESTONES.md](./MODULE-DEPENDENCIES-AND-MILESTONES.md) and [DEVELOPMENT-CHECKLIST.md](./DEVELOPMENT-CHECKLIST.md) for detailed dependency trees.

| Milestone | Scope | Current Status |
| --- | --- | --- |
| **M0** | Requirements review, blueprint, ER diagram, dependency plan | Complete |
| **M1** | Monorepo (`apps/*`, `packages/*`, `services/*`), PostgreSQL + Alembic | Complete |
| **M2** | Google OAuth, Permanent IDs, Passwords, RBAC/ABAC, AdminTask | Complete |
| **M3** | Academies, Batches, Verifications, Memberships, Signed QR Digital Cards, Transfers | Complete |
| **M4** | Training Schedules, Attendance, Crash-Recovering Stopwatch, Analytics, Safety/Medical | Complete |
| **M5** | League Seasons/Teams/Rosters, Competitions, Venue QR, BYOC, Bibs, Official Timing, Results, Certs | Complete |
| **M6** | Invoices, Webhooks, Offline Proofs, Two-Step Refunds, Ledger, Period Close, Sponsorships, CMS, Privacy, Offline Sync | Complete |
| **Milestone A** | Repository sync + P1/P2 security, ownership, refund settlement, sync conflict & Docker hardening | Complete |
| **Milestone B** | `/recover`, `/register/status`, `AccountSecurityPanel`, `SupportTicketPanel`, Student Overview/Charts, Coach Multi-Lane Stopwatch & `7.17` External Mode, Permission-Filtered Admin Nav | Complete |
| **Milestone C** | Distributed Redis Rate Limiter, S3 Object Storage Adapter, `SKIP LOCKED` Outbox Worker, Section 19 Docs Suite | Complete |
| **M7–M8** | Production PostgreSQL high-concurrency benchmark (`20k`/`2k`), live Chrome E2E QA, external pen-test, legal sign-off, pilot & launch | Pending external/prod environment |
