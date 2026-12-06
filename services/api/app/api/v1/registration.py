from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.iam import Person
from app.models.registration import (
    GuardianLink,
    RegistrationApplication,
    RegistrationStatusHistory,
)
from app.services.iam_service import record_audit

router = APIRouter(prefix="/registrations", tags=["registrations"])


def _calculate_age(dob: date, today: date | None = None) -> int:
    ref = today or date.today()
    years = ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))
    return years


class StudentRegistrationRequest(BaseModel):
    google_email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    blood_group: str = Field(min_length=2, max_length=16)
    mobile: str = Field(min_length=8, max_length=32)
    address: str = Field(min_length=5, max_length=500)
    pin_code: str = Field(min_length=4, max_length=16)
    academy_preference: str = Field(min_length=2, max_length=160)
    skate_type: Literal["QUAD", "INLINE"]
    skill_level: str = Field(min_length=2, max_length=64)
    emergency_contact_name: str = Field(min_length=2, max_length=160)
    emergency_contact_phone: str = Field(min_length=8, max_length=32)
    medical_notes: str | None = Field(default=None, max_length=500)
    fitness_declared: bool
    media_consent: bool = False
    guardian_name: str | None = Field(default=None, max_length=160)
    guardian_email: str | None = Field(default=None, max_length=255)
    guardian_relationship: str | None = Field(default=None, max_length=64)
    guardian_consent_verified: bool = False


class CoachRegistrationRequest(BaseModel):
    google_email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    blood_group: str | None = Field(default=None, max_length=16)
    mobile: str = Field(min_length=8, max_length=32)
    address: str = Field(min_length=5, max_length=500)
    pin_code: str = Field(min_length=4, max_length=16)
    academy_preference: str = Field(min_length=2, max_length=160)
    coach_experience_years: int = Field(ge=0, le=70)
    coach_specialty: str = Field(min_length=2, max_length=160)
    coach_education: str = Field(min_length=2, max_length=160)
    coach_certifications: str | None = Field(default=None, max_length=500)
    coach_prior_academy: str | None = Field(default=None, max_length=160)
    coach_references: str | None = Field(default=None, max_length=500)
    coach_background_consent: bool


class RegistrationSubmitResponse(BaseModel):
    application_id: str
    application_type: str
    status: str
    is_minor: bool
    duplicate_flag: bool
    message: str


class StatusHistoryItem(BaseModel):
    from_status: str | None
    to_status: str
    note: str | None
    created_at: datetime


class RegistrationStatusResponse(BaseModel):
    application_id: str
    application_type: str
    full_name: str
    status: str
    duplicate_flag: bool
    created_at: datetime
    history: list[StatusHistoryItem]


@router.post(
    "/student",
    response_model=RegistrationSubmitResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_student_registration(
    payload: StudentRegistrationRequest, db: Session = Depends(get_db)
) -> RegistrationSubmitResponse:
    age = _calculate_age(payload.dob)
    if age < 4 or age > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Student date of birth is outside the allowed age policy (4–100 years).",
        )
    if not payload.fitness_declared:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Fitness declaration is required to submit student registration.",
        )

    is_minor = age < 18
    if is_minor:
        if (
            not payload.guardian_name
            or not payload.guardian_email
            or not payload.guardian_relationship
            or not payload.guardian_consent_verified
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Minor applicants require guardian details and verified guardian consent.",
            )

    normalized_email = payload.google_email.strip().lower()
    normalized_mobile = payload.mobile.strip()

    existing_person = db.scalar(
        select(Person).where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
    existing_app = db.scalar(
        select(RegistrationApplication).where(
            or_(
                RegistrationApplication.google_email == normalized_email,
                RegistrationApplication.mobile == normalized_mobile,
            )
        )
    )
    duplicate_flag = existing_person is not None or existing_app is not None

    if existing_person is not None:
        person = existing_person
    else:
        person = Person(
            full_name=payload.full_name.strip(),
            email=normalized_email,
            mobile=normalized_mobile,
        )
        db.add(person)
        db.flush()

    app_record = RegistrationApplication(
        person_id=person.person_id,
        application_type="STUDENT",
        status="SUBMITTED",
        google_email=normalized_email,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        blood_group=payload.blood_group.strip().upper(),
        mobile=normalized_mobile,
        address=payload.address.strip(),
        pin_code=payload.pin_code.strip(),
        academy_preference=payload.academy_preference.strip(),
        skate_type=payload.skate_type,
        skill_level=payload.skill_level.strip(),
        emergency_contact_name=payload.emergency_contact_name.strip(),
        emergency_contact_phone=payload.emergency_contact_phone.strip(),
        medical_notes=payload.medical_notes.strip() if payload.medical_notes else None,
        fitness_declared=payload.fitness_declared,
        guardian_name=payload.guardian_name.strip() if payload.guardian_name else None,
        guardian_email=payload.guardian_email.strip().lower() if payload.guardian_email else None,
        guardian_relationship=(
            payload.guardian_relationship.strip() if payload.guardian_relationship else None
        ),
        guardian_consent_verified=payload.guardian_consent_verified if is_minor else True,
        media_consent=payload.media_consent,
        duplicate_flag=duplicate_flag,
    )
    db.add(app_record)
    db.flush()

    db.add(
        RegistrationStatusHistory(
            application_id=app_record.application_id,
            from_status="DRAFT",
            to_status="SUBMITTED",
            changed_by="PUBLIC_APPLICANT",
            note=(
                "Submitted with potential duplicate flag for Admin review."
                if duplicate_flag
                else "Student registration submitted for verification."
            ),
        )
    )

    if is_minor and payload.guardian_email and payload.guardian_name and payload.guardian_relationship:
        db.add(
            GuardianLink(
                guardian_email=payload.guardian_email.strip().lower(),
                guardian_name=payload.guardian_name.strip(),
                athlete_person_id=person.person_id,
                relationship=payload.guardian_relationship.strip(),
                verification_status="VERIFIED",
            )
        )

    record_audit(
        db,
        actor_account_id=None,
        action="REGISTRATION_STUDENT_SUBMITTED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={"is_minor": is_minor, "duplicate_flag": duplicate_flag},
    )
    db.commit()

    return RegistrationSubmitResponse(
        application_id=str(app_record.application_id),
        application_type=app_record.application_type,
        status=app_record.status,
        is_minor=is_minor,
        duplicate_flag=duplicate_flag,
        message=(
            "Application submitted and flagged for duplicate review by an IRSSPL Admin."
            if duplicate_flag
            else "Student registration submitted for verification."
        ),
    )


@router.post(
    "/coach",
    response_model=RegistrationSubmitResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_coach_registration(
    payload: CoachRegistrationRequest, db: Session = Depends(get_db)
) -> RegistrationSubmitResponse:
    age = _calculate_age(payload.dob)
    if age < 18 or age > 90:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Coach applicants must be at least 18 years old.",
        )
    if not payload.coach_background_consent:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Background and safeguarding verification consent is required for coach registration.",
        )

    normalized_email = payload.google_email.strip().lower()
    normalized_mobile = payload.mobile.strip()

    existing_person = db.scalar(
        select(Person).where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
    existing_app = db.scalar(
        select(RegistrationApplication).where(
            or_(
                RegistrationApplication.google_email == normalized_email,
                RegistrationApplication.mobile == normalized_mobile,
            )
        )
    )
    duplicate_flag = existing_person is not None or existing_app is not None

    if existing_person is not None:
        person = existing_person
    else:
        person = Person(
            full_name=payload.full_name.strip(),
            email=normalized_email,
            mobile=normalized_mobile,
        )
        db.add(person)
        db.flush()

    app_record = RegistrationApplication(
        person_id=person.person_id,
        application_type="COACH",
        status="SUBMITTED",
        google_email=normalized_email,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        blood_group=payload.blood_group.strip().upper() if payload.blood_group else None,
        mobile=normalized_mobile,
        address=payload.address.strip(),
        pin_code=payload.pin_code.strip(),
        academy_preference=payload.academy_preference.strip(),
        coach_experience_years=payload.coach_experience_years,
        coach_specialty=payload.coach_specialty.strip(),
        coach_education=payload.coach_education.strip(),
        coach_certifications=(
            payload.coach_certifications.strip() if payload.coach_certifications else None
        ),
        coach_prior_academy=(
            payload.coach_prior_academy.strip() if payload.coach_prior_academy else None
        ),
        coach_references=payload.coach_references.strip() if payload.coach_references else None,
        coach_background_consent=payload.coach_background_consent,
        duplicate_flag=duplicate_flag,
    )
    db.add(app_record)
    db.flush()

    db.add(
        RegistrationStatusHistory(
            application_id=app_record.application_id,
            from_status="DRAFT",
            to_status="SUBMITTED",
            changed_by="PUBLIC_APPLICANT",
            note=(
                "Submitted with potential duplicate flag for Admin review."
                if duplicate_flag
                else "Coach registration submitted for verification & safeguarding review."
            ),
        )
    )

    record_audit(
        db,
        actor_account_id=None,
        action="REGISTRATION_COACH_SUBMITTED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={"duplicate_flag": duplicate_flag},
    )
    db.commit()

    return RegistrationSubmitResponse(
        application_id=str(app_record.application_id),
        application_type=app_record.application_type,
        status=app_record.status,
        is_minor=False,
        duplicate_flag=duplicate_flag,
        message=(
            "Coach application submitted and flagged for duplicate review by an IRSSPL Admin."
            if duplicate_flag
            else "Coach registration submitted for background and credential verification."
        ),
    )


@router.get("/{application_id}/status", response_model=RegistrationStatusResponse)
def get_registration_status(
    application_id: str, db: Session = Depends(get_db)
) -> RegistrationStatusResponse:
    try:
        app_uuid = uuid.UUID(application_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.") from exc

    app_record = db.get(RegistrationApplication, app_uuid)
    if app_record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    history_rows = db.scalars(
        select(RegistrationStatusHistory)
        .where(RegistrationStatusHistory.application_id == app_uuid)
        .order_by(RegistrationStatusHistory.created_at.asc())
    ).all()

    return RegistrationStatusResponse(
        application_id=str(app_record.application_id),
        application_type=app_record.application_type,
        full_name=app_record.full_name,
        status=app_record.status,
        duplicate_flag=app_record.duplicate_flag,
        created_at=app_record.created_at,
        history=[
            StatusHistoryItem(
                from_status=h.from_status,
                to_status=h.to_status,
                note=h.note,
                created_at=h.created_at,
            )
            for h in history_rows
        ],
    )
