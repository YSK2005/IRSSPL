# IRSSPL Database Architecture

- **Logical ER & Schema Design**: See [DATABASE-ARCHITECTURE.md](./DATABASE-ARCHITECTURE.md).
- **SQLAlchemy 2 Models (`services/api/app/models/`)**:
  - `iam.py`: `Person`, `Role`, `Permission`, `Account`, `AccountPermission`, `AccountSession`, `OnboardingToken`, `AdminTask`, `AuditLog`
  - `registration.py`: `RegistrationApplication`, `RegistrationStatusHistory`, `GuardianLink`, `RegistrationQr`, `ExternalRegistration`, `PublicVerifyToken`
  - `superadmin.py`: `Academy`, `RulebookVersion`, `MasterSetting`
  - `admin_ops.py`: `Batch`, `Competition`, `CompetitionResult`, `Invoice`
  - `student_portal.py`: `Membership`, `AttendanceRecord`, `LeaveRequest`, `TimingRecord`, `EventEntry`, `ConsentPreference`
  - `coach_portal.py`: `PerformanceAssessment`, `CoachLap`
  - `org_mem.py`: `AthleteAcademyProfile`, `BatchEnrollment`, `CoachAssignment`, `PersonalCoachingAssignment`, `AcademyTransfer`, `MembershipPeriod`, `DigitalCard`
  - `safe_lea.py`: `MedicalProfile`, `SafetyChecklist`, `SafetyIncident`, `LeagueSeason`, `LeagueTeam`, `TrialRecord`, `TeamRoster`
  - `evt_res.py`: `CategoryTemplate`, `EventCategory`, `Race`, `OfficialAssignment`, `EventCoach`, `EntryCoachAssociation`, `BibAllocation`, `EventCheckin`, `RaceTiming`, `RaceResultVersion`, `Protest`, `RankingSnapshot`, `Certificate`
  - `bil_fin_spn.py`: `PaymentTransaction`, `RefundRequest`, `FinancialPeriod`, `LedgerEntry`, `ExpenseRecord`, `Sponsor`, `SponsorPackage`, `SponsorContract`, `SponsorDeliverable`
  - `com_prv_off.py`: `PublicAnnouncement`, `NotificationPreference`, `Notification`, `PolicyVersion`, `PrivacyRequest`, `LegalHold`, `SyncOperation`
  - `ops_extra.py`: `StoredFile`, `SupportTicket`, `OutboxEvent`
- **Alembic Migrations (`services/api/alembic/versions/`)**:
  1. `5862d20c5963` — `initial_irsspl_schema`
  2. `76775ea47157` — `add_aadhaar_minimization_to_registration`
  3. `fe5a7148f8e7` — `add_files_support_tickets_and_outbox`


---

## 2026-12-15 — Step 2 & Step 5 Schema Additions

- `admin_responsibility_groups`, `admin_group_assignments`, `approval_limits`, `task_assignment_history` (`services/api/app/models/iam.py`)
- `admin_task` extended with `title`, `description`, `responsibility_group_id`, `required_permission`, `priority`, `due_date`, `approval_required`, `escalation_history`, `activity_history`, `completed_at`
- `fee_plans` extended with `academy_id`, `batch_id`, `category_code`, `tax_rate_bps`, `coach_commission_pct`, `status`, `version`, `effective_from`, `effective_to`, `notes`, `updated_at`
- `fee_plan_versions` (`services/api/app/models/superadmin.py`) for price version history and approvals
- `invoices` extended with `fee_plan_id`, `pricing_version`, `tax_minor`, `discount_minor`, `pricing_snapshot` (`services/api/app/models/admin_ops.py`)
- Migrations: `a1b2c3d4e5f6_extend_fee_plans_pricing_controls.py` -> `b2c3d4e5f6a7_step2_admin_groups_permissions_and_pricing_versions.py`
