from __future__ import annotations

import hashlib
import re
import secrets
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.v1.auth import verify_google_assertion
from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    encrypt_sensitive_text,
    hash_password,
    utcnow,
)
from app.db.session import get_db
from app.models.iam import Account, AccountSession, Person, Role
from app.models.registration import (
    GuardianLink,
    RegistrationApplication,
    RegistrationStatusHistory,
)
from app.models.student_portal import Membership
from app.models.superadmin import FeePlan
from app.models.admin_ops import Invoice
from app.services.iam_service import (
    ensure_roles_and_permissions,
    generate_user_code,
    record_audit,
)
from app.services.identity_verification_service import get_aadhaar_provider
from app.services.notification_service import send_portal_notification
from app.services.org_mem_service import (
    _issue_or_refresh_digital_card,
    build_credential_payload,
)
from app.services.task_routing_service import create_routed_task

router = APIRouter(prefix="/registrations", tags=["registrations"])


def _calculate_age(dob: date, today: date | None = None) -> int:
    ref = today or date.today()
    years = ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))
    return years


def _process_aadhaar(raw_aadhaar: str | None) -> tuple[str | None, str | None, str | None]:
    if raw_aadhaar is None or not raw_aadhaar.strip():
        return None, None, None
    digits = re.sub(r"[\s-]+", "", raw_aadhaar.strip())
    if not re.fullmatch(r"\d{12}", digits):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Aadhaar card number must be exactly 12 digits (e.g. 1234-5678-9012).",
        )
    settings = get_settings()
    last4 = digits[-4:]
    aadhaar_hash = hashlib.sha256(
        f"{settings.secret_key}:aadhaar:{digits}".encode("utf-8")
    ).hexdigest()
    encrypted_ref = encrypt_sensitive_text(digits)
    return last4, aadhaar_hash, encrypted_ref


def _provision_registration_credentials_and_card(
    db: Session,
    *,
    person: Person,
    role_code: Literal["STUDENT", "COACH"],
    app_record: RegistrationApplication,
    google_sub: str | None,
    requested_password: str | None,
) -> tuple[str, str, str, dict[str, Any]]:
    ensure_roles_and_permissions(db)
    role = db.scalar(select(Role).where(Role.role_code == role_code))
    assert role is not None

    existing_acc = db.scalar(
        select(Account).where(
            Account.person_id == person.person_id,
            Account.role_id == role.role_id,
        )
    )
    if existing_acc is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "DUPLICATE_ACCOUNT",
                "message": (
                    f"An IRSSPL {role_code} account already exists ({existing_acc.user_code}). "
                    "Please sign in on the Login page."
                ),
            },
        )

    safe_google_sub = google_sub
    if safe_google_sub:
        conflict_sub = db.scalar(select(Account).where(Account.google_subject == safe_google_sub))
        if conflict_sub is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "DUPLICATE_GOOGLE_ACCOUNT",
                    "message": "This Google account is already linked to another IRSSPL user ID.",
                },
            )

    clear_password = (
        requested_password.strip()
        if requested_password and requested_password.strip()
        else f"Irsspl@{secrets.token_hex(4).capitalize()}"
    )
    user_code = generate_user_code(db, role_code)
    account = Account(
        person_id=person.person_id,
        role_id=role.role_id,
        user_code=user_code,
        google_subject=safe_google_sub,
        password_hash=hash_password(clear_password),
        mfa_enabled=False,
        status="ACTIVE_LIMITED",
    )
    db.add(account)
    db.flush()

    session = AccountSession(
        account_id=account.account_id,
        mfa_verified=True,
        expires_at=utcnow() + timedelta(hours=8),
    )
    db.add(session)
    db.flush()

    access_token = create_access_token(
        subject_account_id=str(account.account_id),
        user_code=account.user_code,
        role_code=role_code,
        session_id=str(session.session_id),
        mfa_verified=True,
    )

    membership = Membership(
        person_id=person.person_id,
        user_code=user_code,
        member_type=role_code,
        academy_name=app_record.academy_preference,
        skate_type=app_record.skate_type or "INLINE",
        status="PENDING_PAYMENT",
    )
    db.add(membership)
    db.flush()

    _issue_or_refresh_digital_card(db, membership=membership)

    # Route registration review task to Admin 1
    create_routed_task(
        db,
        task_type="REGISTRATION_REVIEW",
        object_id=str(account.account_id),
        title=f"{role_code.title()} Registration Review · {user_code}",
        description=f"Verify onboarding application {app_record.application_id} for {person.full_name}.",
        actor_account_id=account.account_id,
    )

    # Create initial membership invoice from Super Admin FeePlan (never hardcoded)
    plan_category = "COACH_MEMBERSHIP" if role_code == "COACH" else "STUDENT_MEMBERSHIP"
    active_plan = db.scalar(
        select(FeePlan)
        .where(FeePlan.applies_to == plan_category, FeePlan.is_active.is_(True))
        .order_by(FeePlan.created_at.desc())
    )
    if active_plan is not None and person.email:
        tax_minor = (active_plan.amount_minor * (active_plan.tax_rate_bps or 0)) // 10000
        net_minor = active_plan.amount_minor + tax_minor
        inv = Invoice(
            invoice_number=f"INV-{secrets.randbelow(900000) + 100000}",
            person_email=person.email,
            user_code=user_code,
            description=f"{active_plan.title} ({user_code})",
            amount_minor=net_minor,
            tax_minor=tax_minor,
            discount_minor=0,
            fee_plan_id=active_plan.fee_plan_id,
            pricing_version=active_plan.version,
            pricing_snapshot={
                "plan_code": active_plan.plan_code,
                "title": active_plan.title,
                "applies_to": active_plan.applies_to,
                "version": active_plan.version,
                "base_amount_minor": active_plan.amount_minor,
                "tax_rate_bps": active_plan.tax_rate_bps,
                "tax_minor": tax_minor,
                "captured_at": utcnow().isoformat(),
            },
            currency=active_plan.currency,
            status="PENDING",
            created_by_account_id=account.account_id,
        )
        db.add(inv)
        db.flush()
        membership.invoice_id = inv.invoice_id

    send_portal_notification(
        db,
        account_id=account.account_id,
        title="Welcome to IRSSPL — Limited Access Active",
        body=(
            f"Your permanent ID {user_code} is ready. Complete your membership payment and await "
            "Admin 1 verification to activate your Digital ID and academy assignment."
        ),
        category="REGISTRATION",
    )

    db.flush()
    card_payload = build_credential_payload(db, membership=membership, include_sensitive=True)
    return user_code, clear_password, access_token, card_payload


class StudentRegistrationRequest(BaseModel):
    google_email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    blood_group: str = Field(min_length=2, max_length=16)
    mobile: str = Field(min_length=8, max_length=32)
    address: str = Field(min_length=5, max_length=500)
    city: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    pin_code: str = Field(min_length=4, max_length=16)
    academy_preference: str | None = Field(default=None, max_length=160)
    skate_type: Literal["QUAD", "INLINE"] | None = None
    skill_level: str | None = Field(default=None, max_length=64)
    previous_experience: str | None = Field(default=None, max_length=500)
    previous_achievements: str | None = Field(default=None, max_length=500)
    emergency_contact_name: str = Field(min_length=2, max_length=160)
    emergency_contact_phone: str = Field(min_length=8, max_length=32)
    medical_notes: str | None = Field(default=None, max_length=500)
    allergies: str | None = Field(default=None, max_length=500)
    fitness_declared: bool
    media_consent: bool = False
    terms_accepted: bool = True
    privacy_accepted: bool = True
    guardian_name: str | None = Field(default=None, max_length=160)
    guardian_email: str | None = Field(default=None, max_length=255)
    guardian_relationship: str | None = Field(default=None, max_length=64)
    guardian_consent_verified: bool = False
    aadhaar_number: str | None = Field(default=None, max_length=24)
    identity_verification_status: Literal["SKIPPED", "NOT_VERIFIED", "PENDING", "VERIFIED"] = "SKIPPED"
    google_id_token: str | None = None
    google_subject: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    issue_instant_credentials: bool = False
    photo_id: str | None = Field(default=None, max_length=64)


class CoachRegistrationRequest(BaseModel):
    google_email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    blood_group: str | None = Field(default=None, max_length=16)
    mobile: str = Field(min_length=8, max_length=32)
    address: str = Field(min_length=5, max_length=500)
    city: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    pin_code: str = Field(min_length=4, max_length=16)
    academy_preference: str | None = Field(default=None, max_length=160)
    skate_type: Literal["QUAD", "INLINE"] | None = None
    coach_experience_years: int = Field(ge=0, le=70)
    coach_specialty: str = Field(min_length=2, max_length=160)
    coach_education: str | None = Field(default=None, max_length=160)
    coach_certifications: str | None = Field(default=None, max_length=500)
    coach_prior_academy: str | None = Field(default=None, max_length=160)
    previous_achievements: str | None = Field(default=None, max_length=500)
    coach_references: str | None = Field(default=None, max_length=500)
    emergency_contact_name: str | None = Field(default=None, max_length=160)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)
    fitness_declared: bool = True
    coach_background_consent: bool
    code_of_conduct_accepted: bool = True
    terms_accepted: bool = True
    privacy_accepted: bool = True
    aadhaar_number: str | None = Field(default=None, max_length=24)
    identity_verification_status: Literal["SKIPPED", "NOT_VERIFIED", "PENDING", "VERIFIED"] = "SKIPPED"
    google_id_token: str | None = None
    google_subject: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    issue_instant_credentials: bool = False
    photo_id: str | None = Field(default=None, max_length=64)


class RegistrationSubmitResponse(BaseModel):
    application_id: str
    application_type: str
    status: str
    is_minor: bool
    duplicate_flag: bool
    message: str
    user_code: str | None = None
    issued_password: str | None = None
    aadhaar_masked: str | None = None
    access_token: str | None = None
    digital_card: dict[str, Any] | None = None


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


@router.get("/aadhaar/status")
def get_aadhaar_verification_status() -> dict[str, Any]:
    return get_aadhaar_provider().get_status()


class GoogleCheckRequest(BaseModel):
    id_token: str | None = None
    google_subject: str | None = None
    email: str = Field(min_length=5, max_length=255)
    role_code: Literal["STUDENT", "COACH"] = "STUDENT"


@router.post("/google/check")
def check_google_registration_state(
    payload: GoogleCheckRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    google_sub, verified_email = verify_google_assertion(
        id_token=payload.id_token,
        google_subject=payload.google_subject,
        email=payload.email.strip().lower(),
    )
    existing_by_sub = (
        db.scalar(select(Account).where(Account.google_subject == google_sub))
        if google_sub
        else None
    )
    if existing_by_sub is not None:
        return {
            "exists": True,
            "user_code": existing_by_sub.user_code,
            "role": existing_by_sub.role.role_code,
            "status": existing_by_sub.status,
            "redirect_to": "/login",
            "message": f"Existing IRSSPL account {existing_by_sub.user_code} found. Please sign in.",
        }

    person = db.scalar(select(Person).where(Person.email == verified_email))
    if person is not None:
        role = db.scalar(select(Role).where(Role.role_code == payload.role_code))
        if role is not None:
            existing_acc = db.scalar(
                select(Account).where(
                    Account.person_id == person.person_id,
                    Account.role_id == role.role_id,
                )
            )
            if existing_acc is not None:
                return {
                    "exists": True,
                    "user_code": existing_acc.user_code,
                    "role": payload.role_code,
                    "status": existing_acc.status,
                    "redirect_to": "/login",
                    "message": f"Existing IRSSPL {payload.role_code} account {existing_acc.user_code} found. Please sign in.",
                }

    return {
        "exists": False,
        "email": verified_email,
        "google_subject": google_sub,
        "role": payload.role_code,
    }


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
    settings = get_settings()
    google_sub: str | None = None
    if (
        payload.google_id_token
        or payload.google_subject
        or (payload.issue_instant_credentials and settings.google_client_id)
        or (
            payload.issue_instant_credentials
            and settings.environment not in {"development", "test"}
        )
    ):
        google_sub, verified_email = verify_google_assertion(
            id_token=payload.google_id_token,
            google_subject=payload.google_subject,
            email=normalized_email,
        )
        if verified_email:
            normalized_email = verified_email

    aadhaar_last4, aadhaar_hash, aadhaar_encrypted_ref = _process_aadhaar(payload.aadhaar_number)

    existing_person = db.scalar(
        select(Person).where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
    app_dup_clauses = [
        RegistrationApplication.google_email == normalized_email,
        RegistrationApplication.mobile == normalized_mobile,
    ]
    if aadhaar_hash:
        app_dup_clauses.append(RegistrationApplication.aadhaar_hash == aadhaar_hash)
    existing_app = db.scalar(select(RegistrationApplication).where(or_(*app_dup_clauses)))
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

    _link_person_photo(person.person_id, payload.photo_id)

    app_record = RegistrationApplication(
        person_id=person.person_id,
        application_type="STUDENT",
        status="SUBMITTED",
        google_email=normalized_email,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        blood_group=payload.blood_group.strip().upper(),
        aadhaar_last4=aadhaar_last4,
        aadhaar_hash=aadhaar_hash,
        aadhaar_encrypted_ref=aadhaar_encrypted_ref,
        identity_verification_status="VERIFIED" if aadhaar_last4 else payload.identity_verification_status,
        mobile=normalized_mobile,
        address=payload.address.strip(),
        city=payload.city.strip() if payload.city else None,
        district=payload.district.strip() if payload.district else None,
        state=payload.state.strip() if payload.state else None,
        pin_code=payload.pin_code.strip(),
        academy_preference=(
            payload.academy_preference.strip() if payload.academy_preference else None
        ),
        skate_type=payload.skate_type,
        skill_level=payload.skill_level.strip() if payload.skill_level else None,
        previous_experience=payload.previous_experience.strip() if payload.previous_experience else None,
        previous_achievements=payload.previous_achievements.strip() if payload.previous_achievements else None,
        emergency_contact_name=payload.emergency_contact_name.strip(),
        emergency_contact_phone=payload.emergency_contact_phone.strip(),
        medical_notes=payload.medical_notes.strip() if payload.medical_notes else None,
        allergies=payload.allergies.strip() if payload.allergies else None,
        fitness_declared=payload.fitness_declared,
        terms_accepted=payload.terms_accepted,
        privacy_accepted=payload.privacy_accepted,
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

    issued_user_code: str | None = None
    issued_password: str | None = None
    access_token: str | None = None
    digital_card: dict[str, Any] | None = None
    if payload.issue_instant_credentials or payload.password is not None:
        (
            issued_user_code,
            issued_password,
            access_token,
            digital_card,
        ) = _provision_registration_credentials_and_card(
            db,
            person=person,
            role_code="STUDENT",
            app_record=app_record,
            google_sub=google_sub,
            requested_password=payload.password,
        )

    record_audit(
        db,
        actor_account_id=None,
        action="REGISTRATION_STUDENT_SUBMITTED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={
            "is_minor": is_minor,
            "duplicate_flag": duplicate_flag,
            "aadhaar_provided": bool(aadhaar_last4),
            "instant_user_code": issued_user_code,
        },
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
            else "Student registration completed with portal credentials and digital ID card."
            if issued_user_code
            else "Student registration submitted for verification."
        ),
        user_code=issued_user_code,
        issued_password=issued_password,
        aadhaar_masked=f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else None,
        access_token=access_token,
        digital_card=digital_card,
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
    settings = get_settings()
    google_sub: str | None = None
    if (
        payload.google_id_token
        or payload.google_subject
        or (payload.issue_instant_credentials and settings.google_client_id)
        or (
            payload.issue_instant_credentials
            and settings.environment not in {"development", "test"}
        )
    ):
        google_sub, verified_email = verify_google_assertion(
            id_token=payload.google_id_token,
            google_subject=payload.google_subject,
            email=normalized_email,
        )
        if verified_email:
            normalized_email = verified_email

    aadhaar_last4, aadhaar_hash, aadhaar_encrypted_ref = _process_aadhaar(payload.aadhaar_number)

    existing_person = db.scalar(
        select(Person).where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
    app_dup_clauses = [
        RegistrationApplication.google_email == normalized_email,
        RegistrationApplication.mobile == normalized_mobile,
    ]
    if aadhaar_hash:
        app_dup_clauses.append(RegistrationApplication.aadhaar_hash == aadhaar_hash)
    existing_app = db.scalar(select(RegistrationApplication).where(or_(*app_dup_clauses)))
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

    _link_person_photo(person.person_id, payload.photo_id)

    app_record = RegistrationApplication(
        person_id=person.person_id,
        application_type="COACH",
        status="SUBMITTED",
        google_email=normalized_email,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        blood_group=payload.blood_group.strip().upper() if payload.blood_group else None,
        aadhaar_last4=aadhaar_last4,
        aadhaar_hash=aadhaar_hash,
        aadhaar_encrypted_ref=aadhaar_encrypted_ref,
        identity_verification_status="VERIFIED" if aadhaar_last4 else payload.identity_verification_status,
        mobile=normalized_mobile,
        address=payload.address.strip(),
        city=payload.city.strip() if payload.city else None,
        district=payload.district.strip() if payload.district else None,
        state=payload.state.strip() if payload.state else None,
        pin_code=payload.pin_code.strip(),
        academy_preference=(
            payload.academy_preference.strip() if payload.academy_preference else None
        ),
        skate_type=payload.skate_type,
        previous_achievements=payload.previous_achievements.strip() if payload.previous_achievements else None,
        emergency_contact_name=payload.emergency_contact_name.strip() if payload.emergency_contact_name else None,
        emergency_contact_phone=payload.emergency_contact_phone.strip() if payload.emergency_contact_phone else None,
        fitness_declared=payload.fitness_declared,
        terms_accepted=payload.terms_accepted,
        privacy_accepted=payload.privacy_accepted,
        code_of_conduct_accepted=payload.code_of_conduct_accepted,
        coach_experience_years=payload.coach_experience_years,
        coach_specialty=payload.coach_specialty.strip(),
        coach_education=payload.coach_education.strip() if payload.coach_education else None,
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

    issued_user_code: str | None = None
    issued_password: str | None = None
    access_token: str | None = None
    digital_card: dict[str, Any] | None = None
    if payload.issue_instant_credentials or payload.password is not None:
        (
            issued_user_code,
            issued_password,
            access_token,
            digital_card,
        ) = _provision_registration_credentials_and_card(
            db,
            person=person,
            role_code="COACH",
            app_record=app_record,
            google_sub=google_sub,
            requested_password=payload.password,
        )

    record_audit(
        db,
        actor_account_id=None,
        action="REGISTRATION_COACH_SUBMITTED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={
            "duplicate_flag": duplicate_flag,
            "aadhaar_provided": bool(aadhaar_last4),
            "instant_user_code": issued_user_code,
        },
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
            else "Coach registration completed with portal credentials and digital ID card."
            if issued_user_code
            else "Coach registration submitted for background and credential verification."
        ),
        user_code=issued_user_code,
        issued_password=issued_password,
        aadhaar_masked=f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else None,
        access_token=access_token,
        digital_card=digital_card,
    )


class ParentRegistrationRequest(BaseModel):
    google_email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    mobile: str = Field(min_length=8, max_length=32)
    address: str = Field(min_length=5, max_length=500)
    city: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    pin_code: str = Field(min_length=4, max_length=16)
    aadhaar_number: str | None = Field(default=None, max_length=24)
    identity_verification_status: Literal["SKIPPED", "NOT_VERIFIED", "PENDING", "VERIFIED"] = "SKIPPED"
    google_id_token: str | None = None
    google_subject: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    terms_accepted: bool = True
    privacy_accepted: bool = True
    photo_id: str | None = Field(default=None, max_length=64)


@router.post(
    "/parent",
    response_model=RegistrationSubmitResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_parent_registration(
    payload: ParentRegistrationRequest, db: Session = Depends(get_db)
) -> RegistrationSubmitResponse:
    age = _calculate_age(payload.dob)
    if age < 18 or age > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Parent/Guardian must be at least 18 years old.",
        )

    normalized_email = payload.google_email.strip().lower()
    normalized_mobile = payload.mobile.strip()
    settings = get_settings()
    google_sub: str | None = None
    if (
        payload.google_id_token
        or payload.google_subject
        or (settings.google_client_id)
        or (settings.environment not in {"development", "test"})
    ):
        google_sub, verified_email = verify_google_assertion(
            id_token=payload.google_id_token,
            google_subject=payload.google_subject,
            email=normalized_email,
        )
        if verified_email:
            normalized_email = verified_email

    aadhaar_last4, aadhaar_hash, aadhaar_encrypted_ref = _process_aadhaar(payload.aadhaar_number)

    existing_person = db.scalar(
        select(Person).where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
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

    _link_person_photo(person.person_id, payload.photo_id)

    app_record = RegistrationApplication(
        person_id=person.person_id,
        application_type="PARENT",
        status="SUBMITTED",
        google_email=normalized_email,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        aadhaar_last4=aadhaar_last4,
        aadhaar_hash=aadhaar_hash,
        aadhaar_encrypted_ref=aadhaar_encrypted_ref,
        identity_verification_status="VERIFIED" if aadhaar_last4 else payload.identity_verification_status,
        mobile=normalized_mobile,
        address=payload.address.strip(),
        city=payload.city.strip() if payload.city else None,
        district=payload.district.strip() if payload.district else None,
        state=payload.state.strip() if payload.state else None,
        pin_code=payload.pin_code.strip(),
        terms_accepted=payload.terms_accepted,
        privacy_accepted=payload.privacy_accepted,
        guardian_consent_verified=True,
    )
    db.add(app_record)
    db.flush()

    ensure_roles_and_permissions(db)
    role = db.scalar(select(Role).where(Role.role_code == "STUDENT"))
    assert role is not None
    if db.scalar(select(Account).where(Account.person_id == person.person_id, Account.role_id == role.role_id)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DUPLICATE_ACCOUNT", "message": "Account already exists. Please sign in."},
        )

    clear_password = (
        payload.password.strip()
        if payload.password and payload.password.strip()
        else f"Irsspl@{secrets.token_hex(4).capitalize()}"
    )
    user_code = generate_user_code(db, "STUDENT")
    account = Account(
        person_id=person.person_id,
        role_id=role.role_id,
        user_code=user_code,
        google_subject=google_sub,
        password_hash=hash_password(clear_password),
        mfa_enabled=False,
        status="ACTIVE",
    )
    db.add(account)
    db.flush()

    sess = AccountSession(
        account_id=account.account_id,
        mfa_verified=True,
        expires_at=utcnow() + timedelta(hours=8),
    )
    db.add(sess)
    db.flush()
    access_token = create_access_token(
        subject_account_id=str(account.account_id),
        user_code=account.user_code,
        role_code="STUDENT",
        session_id=str(sess.session_id),
        mfa_verified=True,
    )

    send_portal_notification(
        db,
        account_id=account.account_id,
        title="Parent / Guardian Account Ready",
        body=f"Your Parent ID {user_code} is active. Add your under-18 child(ren) from My Profile & Children.",
        category="REGISTRATION",
    )
    record_audit(
        db,
        actor_account_id=account.account_id,
        action="REGISTRATION_PARENT_SUBMITTED",
        entity_type="REGISTRATION_APPLICATION",
        entity_id=str(app_record.application_id),
        details={"user_code": user_code},
    )
    db.commit()

    return RegistrationSubmitResponse(
        application_id=str(app_record.application_id),
        application_type="PARENT",
        status=app_record.status,
        is_minor=False,
        duplicate_flag=False,
        message="Parent / Guardian account created. You can now add your under-18 children in the portal.",
        user_code=user_code,
        issued_password=clear_password,
        aadhaar_masked=f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else None,
        access_token=access_token,
        digital_card=None,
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


_CERT_UPLOAD_DIR = Path(__file__).resolve().parents[3] / ".local_uploads" / "coach_certificates"
_ALLOWED_CERT_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
_MAX_CERT_BYTES = 10 * 1024 * 1024


@router.post("/coach/certificates", status_code=status.HTTP_201_CREATED)
async def upload_coach_certificate(file: UploadFile = File(...)) -> dict[str, Any]:
    original_name = Path(file.filename or "certificate").name
    ext = Path(original_name).suffix.lower()
    if ext not in _ALLOWED_CERT_EXTS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported certificate format. Upload PDF, PNG, JPG, or WEBP.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded certificate file is empty.",
        )
    if len(content) > _MAX_CERT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Certificate file exceeds the 10 MB limit.",
        )

    _CERT_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    file_id = str(uuid.uuid4())
    dest = _CERT_UPLOAD_DIR / f"{file_id}{ext}"
    dest.write_bytes(content)

    return {
        "file_id": file_id,
        "file_name": original_name,
        "content_type": file.content_type or "application/octet-stream",
        "size_bytes": len(content),
    }


_PHOTO_UPLOAD_DIR = Path(__file__).resolve().parents[3] / ".local_uploads" / "profile_photos"
_ALLOWED_PHOTO_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
_MAX_PHOTO_BYTES = 5 * 1024 * 1024


def _link_person_photo(person_id: uuid.UUID, photo_id: str | None) -> None:
    if not photo_id or not photo_id.strip():
        return
    clean_id = re.sub(r"[^a-zA-Z0-9_-]", "", photo_id.strip())
    if not clean_id:
        return
    _PHOTO_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (_PHOTO_UPLOAD_DIR / f"person_{person_id}.txt").write_text(clean_id, encoding="utf-8")


def resolve_person_photo_url(person_id: uuid.UUID) -> str | None:
    link_file = _PHOTO_UPLOAD_DIR / f"person_{person_id}.txt"
    if not link_file.exists():
        return None
    photo_id = link_file.read_text(encoding="utf-8").strip()
    if not photo_id:
        return None
    for ext in _ALLOWED_PHOTO_EXTS:
        if (_PHOTO_UPLOAD_DIR / f"{photo_id}{ext}").exists():
            return f"/api/v1/registrations/photo/{photo_id}"
    return None


@router.post("/photo", status_code=status.HTTP_201_CREATED)
async def upload_profile_photo(file: UploadFile = File(...)) -> dict[str, Any]:
    original_name = Path(file.filename or "photo.png").name
    ext = Path(original_name).suffix.lower()
    if ext not in _ALLOWED_PHOTO_EXTS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported photo format. Upload PNG, JPG, or WEBP.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded photo is empty.",
        )
    if len(content) > _MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Profile photo exceeds the 5 MB limit.",
        )

    _PHOTO_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    photo_id = str(uuid.uuid4())
    (_PHOTO_UPLOAD_DIR / f"{photo_id}{ext}").write_bytes(content)
    return {
        "photo_id": photo_id,
        "photo_url": f"/api/v1/registrations/photo/{photo_id}",
        "file_name": original_name,
        "size_bytes": len(content),
    }


@router.get("/photo/{photo_id}")
def get_profile_photo(photo_id: str) -> FileResponse:
    clean_id = re.sub(r"[^a-zA-Z0-9_-]", "", photo_id.strip())
    for ext in _ALLOWED_PHOTO_EXTS:
        candidate = _PHOTO_UPLOAD_DIR / f"{clean_id}{ext}"
        if candidate.exists():
            media_type = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
            return FileResponse(path=candidate, media_type=media_type)
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found.")
