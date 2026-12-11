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
