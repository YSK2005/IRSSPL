from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.db.base import Base


class RegistrationApplication(Base):
    __tablename__ = "registration_applications"

    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    person_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("person.person_id"), nullable=True, index=True
    )
    application_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="SUBMITTED", index=True)

    google_email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    dob: Mapped[date] = mapped_column(Date, nullable=False)
    gender: Mapped[str] = mapped_column(String(32), nullable=False)
    blood_group: Mapped[str | None] = mapped_column(String(16), nullable=True)
    aadhaar_last4: Mapped[str | None] = mapped_column(String(4), nullable=True)
    aadhaar_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    aadhaar_encrypted_ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    identity_verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="SKIPPED"
    )
    mobile: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    district: Mapped[str | None] = mapped_column(String(80), nullable=True)
    state: Mapped[str | None] = mapped_column(String(80), nullable=True)
    pin_code: Mapped[str] = mapped_column(String(16), nullable=False)

    academy_preference: Mapped[str | None] = mapped_column(String(160), nullable=True)
    skate_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    skill_level: Mapped[str | None] = mapped_column(String(64), nullable=True)
    previous_experience: Mapped[str | None] = mapped_column(Text, nullable=True)
    previous_achievements: Mapped[str | None] = mapped_column(Text, nullable=True)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    medical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    allergies: Mapped[str | None] = mapped_column(Text, nullable=True)
    fitness_declared: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    terms_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    privacy_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    code_of_conduct_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    guardian_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    guardian_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    guardian_relationship: Mapped[str | None] = mapped_column(String(64), nullable=True)
    guardian_consent_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    media_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    coach_experience_years: Mapped[int | None] = mapped_column(Integer, nullable=True)
    coach_specialty: Mapped[str | None] = mapped_column(String(160), nullable=True)
    coach_education: Mapped[str | None] = mapped_column(String(160), nullable=True)
    coach_certifications: Mapped[str | None] = mapped_column(Text, nullable=True)
    coach_prior_academy: Mapped[str | None] = mapped_column(String(160), nullable=True)
    coach_references: Mapped[str | None] = mapped_column(Text, nullable=True)
    coach_background_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    duplicate_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reviewer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class RegistrationStatusHistory(Base):
    __tablename__ = "registration_status_history"

    history_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("registration_applications.application_id"), nullable=False, index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by: Mapped[str] = mapped_column(String(64), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class GuardianLink(Base):
    __tablename__ = "guardian_links"

    link_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    guardian_account_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=True, index=True
    )
    guardian_email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    guardian_name: Mapped[str] = mapped_column(String(160), nullable=False)
    athlete_person_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("person.person_id"), nullable=False, index=True
    )
    relationship: Mapped[str] = mapped_column(String(64), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False, default="VERIFIED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class RegistrationQr(Base):
    __tablename__ = "registration_qrs"

    qr_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    event_title: Mapped[str] = mapped_column(String(200), nullable=False)
    participant_type: Mapped[str] = mapped_column(String(32), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    created_by_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("account.account_id"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ExternalRegistration(Base):
    __tablename__ = "external_registrations"

    external_reg_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    qr_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("registration_qrs.qr_id"), nullable=False, index=True
    )
    person_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("person.person_id"), nullable=False, index=True
    )
    participant_type: Mapped[str] = mapped_column(String(32), nullable=False)
    event_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    dob: Mapped[date] = mapped_column(Date, nullable=False)
    gender: Mapped[str] = mapped_column(String(32), nullable=False)
    mobile: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    skate_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    category: Mapped[str | None] = mapped_column(String(64), nullable=True)
    club_or_academy: Mapped[str | None] = mapped_column(String(160), nullable=True)
    accompanying_athlete_ref: Mapped[str | None] = mapped_column(String(160), nullable=True)
    guardian_consent_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    accreditation_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="REGISTERED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class PublicVerifyToken(Base):
    __tablename__ = "public_verify_tokens"

    verify_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    person_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("person.person_id"), nullable=False, index=True
    )
    user_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    member_type: Mapped[str] = mapped_column(String(32), nullable=False)
    academy_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    skate_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    membership_status: Mapped[str] = mapped_column(String(32), nullable=False, default="ACTIVE")
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
