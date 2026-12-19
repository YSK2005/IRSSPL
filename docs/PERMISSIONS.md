# IRSSPL Roles, Permissions & Access Boundaries

## 1. Platform Roles (`services/api/app/services/iam_service.py`)
- `STUDENT`: Permanent ID `IRSSPL-ST-XXXXXX` (athlete and guardian-scoped wards).
- `COACH`: Permanent ID `IRSSPL-CO-XXXXXX` (approved internal academy coach), plus restricted event-only External Coach (`EXT-CO-XXXXXX` / `Account.status = "EXTERNAL_EVENT"`).
- `ADMIN`: Permanent ID `IRSSPL-AD-XXXXXX` with granular `AccountPermission` assignments.
- `SUPER_ADMIN`: Permanent ID `IRSSPL-SA-XXXXXX` (bypasses `require_permission` checks automatically and governs academy creation, permission grants, financial reopening, rulebooks, and critical approvals).

## 2. Granular Admin Permissions (`DEFAULT_PERMISSIONS`)
| Permission Code | Enforced Endpoints / Portal Tabs |
| --- | --- |
| `registration.review` | `/admin/ops/registrations*`, `/admin/ops/guardian-links*` |
| `admin.tasks.manage` | `/admin/tasks*` claim, transfer, and decisions |
| `academy.ops` | `/admin/ops/academies`, `/admin/ops/batches*`, `/org/*` admin operations |
| `events.manage` | `/admin/ops/competitions*`, `/admin/ops/venue-qrs`, `/competitions*` |
| `results.verify` | `/admin/ops/results*`, `/protests*` |
| `finance.routine` | `/admin/ops/invoices*`, `/payments/{id}/verify`, `/refunds/{id}/decision`, `/refunds/{id}/execute`, `/finance/periods*`, `/expenses` |

## 3. Record-Level & Scope Enforcement (`app/core/deps.py`, `app/services/coach_scope.py`)
- **Unapproved Coaches (`P1-04`)**: Coaches created via instant registration (`ACTIVE_LIMITED`, no `APPROVED` coach application) are blocked (`403 COACH_APPROVAL_REQUIRED`) from `/coach/batches`, `/coach/attendance`, `/coach/timings`, `/coach/assessments`, and `/coach/byoc-requests/*/respond`.
- **Coach Assignment Scope (`P1-05`)**: Internal coaches can read/write attendance, timings, and assessments strictly for athletes in their assigned `Batch`, `CoachAssignment`, `PersonalCoachingAssignment`, or active BYOC `EventEntry` (`403 COACH_SCOPE_FORBIDDEN`).
- **External Coach Restricted Mode (`7.17`)**: `EXTERNAL_EVENT` / `EXT-CO-*` coaches can access only `/coach/overview`, their BYOC confirmations, and event check-ins for themselves or associated competition athletes (`403 EXTERNAL_COACH_RESTRICTED` on internal routes & official timing).
- **Billing & Payment Ownership (`P1-07`)**: `STUDENT` and `COACH` users may only initiate payment intents, offline proofs, or refund requests for invoices matching their `user_code`, `person_email`, or verified `GuardianLink` ward (`403 INVOICE_ACCESS_DENIED`).


---

## 2026-12-15 — Updated 4-Admin Responsibility Group & Granular RBAC Registry

- **4 Default Responsibility Groups**:
  1. `ADMIN_1_ACADEMY_MEMBERSHIP` (Admin 1 — Academy & Membership)
  2. `ADMIN_2_COMPETITION_LEAGUE` (Admin 2 — Competition & League)
  3. `ADMIN_3_FINANCE_ACCOUNTING` (Admin 3 — Finance & Accounting)
  4. `ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE` (Admin 4 — Business, Support & Compliance)
- **Granular Permissions**: Expanded `DEFAULT_PERMISSIONS` in `services/api/app/services/iam_service.py` across Admin 1–4, Common Admin (`admin.dashboard.read`, `admin.tasks.read_assigned`, `admin.tasks.update_assigned`, `admin.tasks.escalate`, `notifications.read_own`, `account.settings.manage_own`), and Exclusive Super Admin (`admins.*`, `pricing.*`, `academy.create`, `rules.configure`, `finance.policy.manage`, `finance.critical.approve`, `results.critical.approve`, `sponsors.agreements.approve`).
- **Session Revocation & MFA**: `PUT /api/v1/admin/accounts/{account_id}/permissions` and `PUT /api/v1/admin/accounts/{account_id}/groups` immediately revoke active `AccountSession` rows. `deps.py` enforces MFA for all roles when `mfa_enabled=True`.

### Central Admin workspace separation

The four Admin responsibility groups share the /admin entry point, not a combined workspace. Navigation and dashboard links are built from the signed-in account’s existing permissions. Academy staff see registrations, batches, guardian links and memberships; competition staff see events, results and league setup; finance staff see invoices and refunds; business and compliance staff see sponsorships, support, safeguarding and membership payment review. Shared tasks and account settings remain available according to their grants.

The API also checks the applicable grants for incident review, league writes, membership and credential administration, and sponsorship reads. Payment reviewers without finance access can verify only invoices explicitly linked to a membership or renewal; Finance and Super Admin retain their wider payment scope.
