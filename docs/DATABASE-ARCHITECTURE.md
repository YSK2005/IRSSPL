# IRSSPL Database Architecture (Step 1 / M0)

> **Engine:** Managed PostgreSQL 16+ (ACID transactions, normalized domain schemas, Alembic migrations).  
> **Conventions:** UUID v4/v7 primary keys (`*_id`), immutable human-readable public IDs (`IRSSPL-ST-000001`, `IRSSPL-CO-000001`), UTC timestamps (`TIMESTAMPTZ`), `NUMERIC(12,2)` or integer minor units for money, optimistic concurrency `version` columns, and private S3 object keys for sensitive documents (never raw Aadhaar/medical blobs in logs or public APIs).

---

## 1. Domain Schemas & Core Entities

### 1.1 `identity` Schema
- `PERSON` (`person_id PK`, `full_name`, `dob`, `gender`, `mobile`, `mobile_verified`, `photo_ref`) — canonical person record; external entrants can exist without an `ACCOUNT`.
- `ROLE` (`role_id PK`, `role_code UNIQUE`) — `STUDENT`, `COACH`, `ADMIN`, `SUPER_ADMIN` (Public is unauthenticated).
- `ACCOUNT` (`account_id PK`, `person_id FK`, `role_id FK`, `user_code UNIQUE`, `google_subject UNIQUE NULL`, `password_hash`, `mfa_enabled`, `status`, `version`).
- `PERMISSION` (`permission_id PK`, `permission_code UNIQUE`) & `ACCOUNT_PERMISSION` (`grant_id PK`, `account_id FK`, `permission_id FK`, `granted_by FK`, `scope JSONB`, `expires_at`).
- `ADMIN_TASK` (`task_id PK`, `assigned_admin_id FK`, `assigned_by FK`, `task_type`, `object_id`, `status`, `version`) — **CR-01** atomic claim & decision.
- `ATHLETE` (`athlete_id PK`, `person_id FK UNIQUE`, `primary_academy_id FK NULL`, `athlete_code UNIQUE`, `skate_type`, `skill_level`).
- `COACH` (`coach_id PK`, `person_id FK UNIQUE`, `coach_code UNIQUE`, `affiliation`, `verification_status`).
- `GUARDIAN_LINK` (`link_id PK`, `guardian_account_id FK`, `athlete_id FK`, `relationship`, `verification_status`) — unique active link per guardian/athlete.
- `IDENTITY_CHECK` (`check_id PK`, `person_id FK`, `reviewer_id FK`, `secure_document_ref`, `status`).

### 1.2 `organization` Schema
- `ACADEMY` (`academy_id PK`, `name`, `address`, `city`, `district`, `state`, `pin_code`, `created_by FK`, `status`) — Super Admin creation only.
- `BATCH` (`batch_id PK`, `academy_id FK`, `name`, `capacity`, `category`, `schedule_ref`).
- `ENROLLMENT` (`enrollment_id PK`, `athlete_id FK`, `batch_id FK`, `starts_on`, `ends_on`, `status`).
- `COACH_ASSIGNMENT` (`assignment_id PK`, `coach_id FK`, `batch_id FK`, `effective_from`, `effective_to`).
- `PERSONAL_COACHING` (`coaching_id PK`, `athlete_id FK`, `coach_id FK`, `academy_id FK`, `status`).
- `ACADEMY_TRANSFER` (`transfer_id PK`, `athlete_id FK`, `from_academy_id FK`, `to_academy_id FK`, `releasing_check`, `receiving_check`, `effective_at`, `status`).

### 1.3 `membership` Schema
- `MEMBERSHIP` (`membership_id PK`, `person_id FK`, `invoice_id FK`, `member_type`, `valid_from`, `valid_until`, `status`) — activated **only** after verified full payment.
- `DIGITAL_CARD` (`card_id PK`, `membership_id FK`, `card_number UNIQUE`, `signed_qr_ref`, `issued_at`, `expires_at`, `revoked_at`).

### 1.4 `training` Schema
- `TRAINING_SESSION` (`session_id PK`, `batch_id FK NULL`, `coaching_id FK NULL`, `coach_id FK`, `scheduled_at`, `status`).
- `ATTENDANCE` (`attendance_id PK`, `session_id FK`, `athlete_id FK`, `check_in_at`, `check_out_at`, `status`) — `UNIQUE(session_id, athlete_id)`.
- `LEAVE_REQUEST` (`leave_id PK`, `athlete_id FK`, `reviewer_id FK`, `from_date`, `to_date`, `status`).
- `TIMING_SESSION` (`timing_id PK`, `session_id FK`, `athlete_id FK`, `elapsed_ms`, `sync_key UNIQUE`, `is_verified`).
- `LAP` (`lap_id PK`, `timing_id FK`, `lap_number`, `duration_ms`, `distance_m`) — `UNIQUE(timing_id, lap_number)`.
- `ASSESSMENT` (`assessment_id PK`, `athlete_id FK`, `coach_id FK`, `goal`, `feedback`, `rating`).

### 1.5 `league` Schema
- `SEASON` (`season_id PK`, `name`, `start_date`, `end_date`, `status`).
- `TEAM` (`team_id PK`, `academy_id FK`, `season_id FK`, `name`, `category`).
- `TEAM_ROSTER` (`roster_id PK`, `team_id FK`, `athlete_id FK`, `roster_role`, `status`, `version`).

### 1.6 `competition`, `scoring`, & `achievements` Schemas
- `RULEBOOK_VERSION` (`rule_version_id PK`, `version UNIQUE`, `rules JSONB`, `effective_at`).
- `COMPETITION` (`event_id PK`, `season_id FK NULL`, `rule_version_id FK`, `created_by FK`, `venue`, `starts_at`, `ends_at`, `status`).
- `CATEGORY` & `EVENT_CATEGORY` (`event_category_id PK`, `event_id FK`, `category_id FK`, `distance_m`, `format`, `capacity`).
- `REGISTRATION_QR` (`qr_id PK`, `event_id FK`, `created_by FK`, `participant_type`, `token_hash UNIQUE`, `expires_at`, `status`) — **CR-02** external-only QR gate.
- `EVENT_ENTRY` (`entry_id PK`, `event_id FK`, `athlete_id FK`, `qr_id FK NULL`, `invoice_id FK NULL`, `entry_source`, `status`, `bib_number`) — `UNIQUE(event_id, bib_number)`.
- `EVENT_COACH` (`event_coach_id PK`, `event_id FK`, `coach_id FK`, `qr_id FK NULL`, `reviewer_id FK`, `credential_status`) — `UNIQUE(event_id, coach_id)`.
- `ENTRY_COACH` (`entry_coach_id PK`, `entry_id FK`, `event_coach_id FK`, `confirmation_status`) — **CR-03** composite FK enforcing same `event_id`.
- `EVENT_CHECKIN`, `RACE`, `RACE_ENTRY`, `OFFICIAL_ASSIGNMENT`, `RACE_TIMING` (`sync_key UNIQUE`).
- `RACE_RESULT` (`result_id PK`, `race_entry_id FK`, `reviewer_id FK`, `version`, `position`, `points`, `result_status`), `PENALTY`, `PROTEST`, `QUALIFICATION` (manual confirmation required), `RANKING`, `AWARD`, `CERTIFICATE` (`certificate_code UNIQUE`, `signed_qr_ref`).

### 1.7 `billing` & `finance` Schemas
- `FEE_PLAN`, `INVOICE` (`invoice_number UNIQUE`), `INVOICE_LINE`, `PAYMENT` (`transaction_ref UNIQUE`), `REFUND` (invariant: `SUM(refunds.amount) <= payment.amount`).
- `LEDGER_ENTRY` (append-only double-entry journal postings), `EXPENSE`, `FINANCIAL_PERIOD` (open/closed lock).

### 1.8 `sponsorship`, `safeguarding`, `compliance`, `communication`, `audit`, `sync`
- `SPONSOR`, `SPONSOR_PACKAGE`, `SPONSOR_CONTRACT`, `SPONSOR_RECEIPT`, `DELIVERABLE`.
- `MEDICAL_PROFILE` (encrypted restricted fields), `SAFETY_INCIDENT`.
- `POLICY_VERSION`, `CONSENT` (separate optional media consent), `PRIVACY_REQUEST` (with legal hold check).
- `NOTIFICATION`, `AUDIT_LOG` (append-only redacted audit), `SYNC_OPERATION` (`UNIQUE(account_id, idempotency_key)`), and `OUTBOX_EVENT` (transactional worker dispatch).

---

## 2. Physical Migration Supporting Tables (PRD Section 5.1)
During Step 2 & Step 5 Alembic migrations, include supporting tables for:
- `registration_application` & `registration_status_history`
- `account_session`, `mfa_credential`, `recovery_token`
- `financial_period`, `journal_header`, `chart_of_accounts`, `settlement_reconciliation`
- `notification_preference`, `notification_attempt`, `public_announcement`, `file_metadata`, `outbox_event`, `legal_hold`, `retention_run`, `sync_conflict`, `config_version`, `support_ticket`.
