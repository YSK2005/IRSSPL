from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_roles
from app.core.security import hash_token
from app.db.session import get_db
from app.models.admin_ops import Batch
from app.models.evt_res import CategoryTemplate
from app.models.iam import Account, Person, Role
from app.models.registration import (
    ExternalRegistration,
    PublicVerifyToken,
    RegistrationApplication,
    RegistrationQr,
)
from app.models.superadmin import Academy, RulebookVersion
from app.services.iam_service import record_audit

router = APIRouter(prefix="/public", tags=["public"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _calculate_age(dob: date) -> int:
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def _generate_accreditation_code(db: Session, participant_type: str) -> str:
    prefix = "EXT-AT" if participant_type == "EXTERNAL_ATHLETE" else "EXT-CO"
    for _ in range(16):
        code = f"{prefix}-{secrets.randbelow(900000) + 100000}"
        existing = db.scalar(
            select(ExternalRegistration).where(ExternalRegistration.accreditation_code == code)
        )
        if existing is None:
            return code
    raise RuntimeError("Unable to allocate unique accreditation code.")


class CreateVenueQrRequest(BaseModel):
    event_code: str = Field(min_length=3, max_length=64)
    event_title: str = Field(min_length=3, max_length=200)
    participant_type: Literal["EXTERNAL_ATHLETE", "EXTERNAL_COACH"]
    ttl_hours: int = Field(default=24, ge=1, le=168)


class CreateVenueQrResponse(BaseModel):
    qr_id: str
    event_code: str
    event_title: str
    participant_type: str
    qr_token: str
    spot_register_url: str
    expires_at: datetime


class VenueQrMetadataResponse(BaseModel):
    qr_id: str
    event_code: str
    event_title: str
    participant_type: str
    expires_at: datetime
    external_only: bool = True
    member_redirect_url: str = "/login"


class SpotRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    dob: date
    gender: str = Field(min_length=1, max_length=32)
    mobile: str = Field(min_length=8, max_length=32)
    email: str = Field(min_length=5, max_length=255)
    skate_type: Literal["QUAD", "INLINE"] | None = None
    category: str | None = Field(default=None, max_length=64)
    club_or_academy: str | None = Field(default=None, max_length=160)
    accompanying_athlete_ref: str | None = Field(default=None, max_length=160)
    guardian_consent_verified: bool = False


class SpotRegisterResponse(BaseModel):
    external_reg_id: str
    accreditation_code: str
    event_code: str
    participant_type: str
    status: str
    grants_annual_membership: bool = False
    message: str


class CreateVerifyTokenRequest(BaseModel):
    user_code: str = Field(min_length=6, max_length=32)
    member_type: Literal["STUDENT", "COACH"]
    academy_name: str | None = Field(default=None, max_length=160)
    skate_type: Literal["QUAD", "INLINE"] | None = None
    membership_status: Literal["ACTIVE", "PENDING_PAYMENT", "EXPIRED", "REVOKED"] = "ACTIVE"
    valid_until: date | None = None


class CreateVerifyTokenResponse(BaseModel):
    verify_token: str
    verify_url: str


class PublicVerifyResponse(BaseModel):
    valid: bool
    user_code: str
    full_name: str
    member_type: str
    academy_name: str | None
    skate_type: str | None
    membership_status: str
    valid_until: date | None
    revoked_at: datetime | None
    stale_warning: str


def _get_active_qr(db: Session, token: str) -> RegistrationQr:
    token_hash = hash_token(token)
    qr = db.scalar(select(RegistrationQr).where(RegistrationQr.token_hash == token_hash))
    if qr is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Venue QR token is invalid.",
        )
    if qr.status != "ACTIVE" or _as_utc(qr.expires_at) <= _utcnow():
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Venue QR token has expired or been revoked.",
        )
    return qr


@router.post(
    "/venue-qr",
    response_model=CreateVenueQrResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_venue_qr(
    payload: CreateVenueQrRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> CreateVenueQrResponse:
    raw_token = secrets.token_urlsafe(24)
    expires_at = _utcnow() + timedelta(hours=payload.ttl_hours)
    qr = RegistrationQr(
        event_code=payload.event_code.strip(),
        event_title=payload.event_title.strip(),
        participant_type=payload.participant_type,
        token_hash=hash_token(raw_token),
        created_by_account_id=auth.account.account_id,
        expires_at=expires_at,
        status="ACTIVE",
    )
    db.add(qr)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EXTERNAL_VENUE_QR_CREATED",
        entity_type="REGISTRATION_QR",
        entity_id=str(qr.qr_id),
        details={"event_code": qr.event_code, "participant_type": qr.participant_type},
    )
    db.commit()
    return CreateVenueQrResponse(
        qr_id=str(qr.qr_id),
        event_code=qr.event_code,
        event_title=qr.event_title,
        participant_type=qr.participant_type,
        qr_token=raw_token,
        spot_register_url=f"/spot-register?token={raw_token}",
        expires_at=qr.expires_at,
    )


@router.get("/spot-register/{token}", response_model=VenueQrMetadataResponse)
def get_spot_register_metadata(token: str, db: Session = Depends(get_db)) -> VenueQrMetadataResponse:
    qr = _get_active_qr(db, token)
    return VenueQrMetadataResponse(
        qr_id=str(qr.qr_id),
        event_code=qr.event_code,
        event_title=qr.event_title,
        participant_type=qr.participant_type,
        expires_at=qr.expires_at,
    )


@router.post(
    "/spot-register/{token}",
    response_model=SpotRegisterResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_spot_registration(
    token: str, payload: SpotRegisterRequest, db: Session = Depends(get_db)
) -> SpotRegisterResponse:
    qr = _get_active_qr(db, token)
    normalized_email = payload.email.strip().lower()
    normalized_mobile = payload.mobile.strip()

    existing_member = db.scalar(
        select(Account)
        .join(Person, Account.person_id == Person.person_id)
        .where(
            or_(Person.email == normalized_email, Person.mobile == normalized_mobile)
        )
    )
    if existing_member is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "EXISTING_MEMBER_REDIRECT",
                "message": (
                    "Existing IRSSPL members cannot register via external venue QR. "
                    "Please sign in with your permanent User ID."
                ),
                "redirect_url": "/login",
            },
        )

    age = _calculate_age(payload.dob)
    if qr.participant_type == "EXTERNAL_ATHLETE":
        if age < 18 and not payload.guardian_consent_verified:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Minor external athletes require verified guardian consent.",
            )
        if not payload.skate_type:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Skate type (QUAD or INLINE) is required for external athletes.",
            )
    else:
        if age < 18:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Accompanying external coaches must be at least 18 years old.",
            )

    person = Person(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        mobile=normalized_mobile,
    )
    db.add(person)
    db.flush()

    accreditation_code = _generate_accreditation_code(db, qr.participant_type)
    ext_reg = ExternalRegistration(
        qr_id=qr.qr_id,
        person_id=person.person_id,
        participant_type=qr.participant_type,
        event_code=qr.event_code,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        gender=payload.gender.strip(),
        mobile=normalized_mobile,
        email=normalized_email,
        skate_type=payload.skate_type,
        category=payload.category.strip() if payload.category else None,
        club_or_academy=payload.club_or_academy.strip() if payload.club_or_academy else None,
        accompanying_athlete_ref=(
            payload.accompanying_athlete_ref.strip() if payload.accompanying_athlete_ref else None
        ),
        guardian_consent_verified=payload.guardian_consent_verified,
        accreditation_code=accreditation_code,
        status="REGISTERED",
    )
    db.add(ext_reg)
    db.flush()

    record_audit(
        db,
        actor_account_id=None,
        action="EXTERNAL_SPOT_REGISTERED",
        entity_type="EXTERNAL_REGISTRATION",
        entity_id=str(ext_reg.external_reg_id),
        details={
            "event_code": qr.event_code,
            "participant_type": qr.participant_type,
            "accreditation_code": accreditation_code,
        },
    )
    db.commit()

    return SpotRegisterResponse(
        external_reg_id=str(ext_reg.external_reg_id),
        accreditation_code=accreditation_code,
        event_code=qr.event_code,
        participant_type=qr.participant_type,
        status=ext_reg.status,
        grants_annual_membership=False,
        message=(
            "Event-only external registration complete. "
            "No annual IRSSPL membership or portal account was created."
        ),
    )


@router.post(
    "/verify-token",
    response_model=CreateVerifyTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_public_verify_token(
    payload: CreateVerifyTokenRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> CreateVerifyTokenResponse:
    account = db.scalar(select(Account).where(Account.user_code == payload.user_code.strip()))
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member user_code not found.")

    raw_token = secrets.token_urlsafe(24)
    record = PublicVerifyToken(
        token_hash=hash_token(raw_token),
        person_id=account.person_id,
        user_code=account.user_code,
        member_type=payload.member_type,
        academy_name=payload.academy_name,
        skate_type=payload.skate_type,
        membership_status=payload.membership_status,
        valid_until=payload.valid_until,
        revoked_at=_utcnow() if payload.membership_status == "REVOKED" else None,
    )
    db.add(record)
    db.commit()
    return CreateVerifyTokenResponse(
        verify_token=raw_token,
        verify_url=f"/public/verify/{raw_token}",
    )


@router.get("/verify/{token}", response_model=PublicVerifyResponse)
def verify_public_membership(token: str, db: Session = Depends(get_db)) -> PublicVerifyResponse:
    token_hash = hash_token(token)
    record = db.scalar(select(PublicVerifyToken).where(PublicVerifyToken.token_hash == token_hash))
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Membership verification token not found.",
        )

    person = db.get(Person, record.person_id)
    is_valid = (
        record.membership_status == "ACTIVE"
        and record.revoked_at is None
        and (record.valid_until is None or record.valid_until >= date.today())
    )
    return PublicVerifyResponse(
        valid=is_valid,
        user_code=record.user_code,
        full_name=person.full_name if person else "IRSSPL Member",
        member_type=record.member_type,
        academy_name=record.academy_name,
        skate_type=record.skate_type,
        membership_status=record.membership_status,
        valid_until=record.valid_until,
        revoked_at=record.revoked_at,
        stale_warning=(
            "Offline QR scans may show stale status if a membership was recently revoked; "
            "online verification reflects current server state."
        ),
    )


@router.get("/academies")
def list_public_academies(db: Session = Depends(get_db)) -> list[dict[str, object]]:
    academies = db.scalars(
        select(Academy).where(Academy.status == "ACTIVE").order_by(Academy.name.asc())
    ).all()
    results: list[dict[str, object]] = []
    for ac in academies:
        active_batches = (
            db.scalar(
                select(func.count(Batch.batch_id)).where(
                    Batch.academy_id == ac.academy_id, Batch.status == "ACTIVE"
                )
            )
            or 0
        )
        results.append(
            {
                "academy_id": str(ac.academy_id),
                "code": ac.code,
                "name": ac.name,
                "address": ac.address,
                "city": ac.city,
                "district": ac.district,
                "state": ac.state,
                "pin_code": ac.pin_code,
                "capacity": ac.capacity,
                "active_batches_count": int(active_batches),
            }
        )
    return results


@router.get("/rulebooks")
def list_public_rulebooks(db: Session = Depends(get_db)) -> dict[str, object]:
    rulebooks = db.scalars(
        select(RulebookVersion)
        .where(RulebookVersion.status == "PUBLISHED")
        .order_by(RulebookVersion.created_at.desc())
    ).all()
    categories = db.scalars(
        select(CategoryTemplate).order_by(CategoryTemplate.template_code.asc())
    ).all()
    return {
        "rulebooks": [
            {
                "rule_version_id": str(r.rule_version_id),
                "version_code": r.version_code,
                "title": r.title,
                "discipline": r.discipline,
                "scoring_rules": r.scoring_rules,
                "effective_at": r.effective_from.isoformat() if r.effective_from else None,
            }
            for r in rulebooks
        ],
        "category_templates": [
            {
                "template_id": str(c.template_id),
                "template_code": c.template_code,
                "name": c.name,
                "age_group": c.age_group,
                "gender": c.gender,
                "skate_type": c.skate_type,
                "default_distance_m": c.default_distance_m,
                "race_format": c.race_format,
            }
            for c in categories
        ],
    }


@router.get("/coaches")
def list_public_coaches(db: Session = Depends(get_db)) -> list[dict[str, object]]:
    """Public accredited IRSSPL coach directory without PII, email, mobile, or Aadhaar data."""
    coach_role = db.scalar(select(Role).where(Role.role_code == "COACH"))
    if coach_role is None:
        return []
    accounts = db.scalars(
        select(Account)
        .where(
            Account.role_id == coach_role.role_id,
            Account.status == "ACTIVE",
        )
        .order_by(Account.user_code.asc())
    ).all()
    out: list[dict[str, object]] = []
    for acc in accounts:
        person = db.get(Person, acc.person_id)
        if person is None:
            continue
        reg = db.scalar(
            select(RegistrationApplication)
            .where(
                RegistrationApplication.person_id == person.person_id,
                RegistrationApplication.application_type == "COACH",
            )
            .order_by(RegistrationApplication.created_at.desc())
        )
        if reg is not None and reg.status not in {"APPROVED", "SUBMITTED", "UNDER_REVIEW"}:
            continue
        batch_count = (
            db.scalar(
                select(func.count(Batch.batch_id)).where(
                    Batch.coach_user_code == acc.user_code,
                    Batch.status == "ACTIVE",
                )
            )
            or 0
        )
        out.append(
            {
                "user_code": acc.user_code,
                "full_name": person.full_name,
                "specialty": (reg.coach_specialty if reg and reg.coach_specialty else "Inline & Quad Speed"),
                "experience_years": reg.coach_experience_years if reg else None,
                "education": reg.coach_education if reg else None,
                "certifications": reg.coach_certifications if reg else None,
                "academy_preference": reg.academy_preference if reg else None,
                "active_batches_count": int(batch_count),
            }
        )
    return out
