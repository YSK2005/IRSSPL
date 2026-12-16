from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, get_current_auth, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.admin_ops import Competition, CompetitionResult
from app.models.evt_res import (
    BibAllocation,
    CategoryTemplate,
    Certificate,
    EntryCoachAssociation,
    EventCategory,
    EventCheckin,
    EventCoach,
    OfficialAssignment,
    Protest,
    Race,
    RaceResultVersion,
    RaceTiming,
    RankingSnapshot,
)
from app.models.iam import Account, Person
from app.models.org_mem import AthleteAcademyProfile
from app.models.registration import ExternalRegistration, GuardianLink
from app.models.student_portal import EventEntry, Membership
from app.models.superadmin import Academy
from app.services.card_export_service import render_certificate_pdf, sign_card_payload
from app.services.coach_scope import (
    ensure_external_coach_event_scope,
    is_external_coach_context,
)
from app.services.iam_service import record_audit

router = APIRouter(tags=["events-race-results"])


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


# ---------- Schemas ----------


class CategoryTemplateCreateRequest(BaseModel):
    template_code: str = Field(min_length=3, max_length=48)
    name: str = Field(min_length=3, max_length=160)
    age_group: str = Field(min_length=2, max_length=48)
    gender: Literal["MALE", "FEMALE", "OPEN"] = "OPEN"
    skate_type: Literal["QUAD", "INLINE"] = "INLINE"
    skill_level: str = Field(default="OPEN", max_length=48)
    default_distance_m: int = Field(default=300, ge=50, le=50000)
    race_format: Literal[
        "TIME_TRIAL", "SPRINT", "HEAT", "ELIMINATION", "POINTS", "RELAY"
    ] = "HEAT"


class EventCategoryCreateRequest(BaseModel):
    template_id: str | None = None
    category_name: str = Field(min_length=2, max_length=120)
    distance_m: int = Field(ge=50, le=50000)
    race_format: Literal[
        "TIME_TRIAL", "SPRINT", "HEAT", "ELIMINATION", "POINTS", "RELAY"
    ] = "HEAT"
    capacity: int = Field(default=64, ge=2, le=1000)
    entry_fee_minor: int = Field(default=50000, ge=0, le=10_000_000)


class RaceCreateRequest(BaseModel):
    event_category_id: str
    stage: Literal["HEAT", "SEMIFINAL", "FINAL", "TIME_TRIAL", "ELIMINATION", "POINTS", "RELAY"] = "HEAT"
    heat_number: int = Field(default=1, ge=1, le=200)
    track_name: str = Field(default="Track-A", min_length=2, max_length=64)
    scheduled_at: datetime
    rest_minutes: int = Field(default=15, ge=5, le=180)


class OfficialAssignRequest(BaseModel):
    user_code: str = Field(min_length=4, max_length=32)
    duty: Literal["STARTER", "TIMING_OPERATOR", "REFEREE"]


class EventCoachCreateRequest(BaseModel):
    coach_code: str = Field(min_length=4, max_length=32)
    coach_name: str = Field(min_length=2, max_length=160)
    coach_source: Literal["IRSSPL", "EXTERNAL"] = "IRSSPL"
    safeguarding_verified: bool = True


class EntryCoachLinkRequest(BaseModel):
    event_coach_id: str


class CheckinRequest(BaseModel):
    participant_type: Literal["ATHLETE", "COACH"]
    participant_ref: str = Field(min_length=3, max_length=64)
    equipment_ok: bool = True
    status: Literal["PRESENT", "ABSENT", "WITHDRAWN"] = "PRESENT"
    sync_key: str | None = Field(default=None, max_length=128)


class OfficialRaceTimingRequest(BaseModel):
    athlete_code: str = Field(min_length=3, max_length=32)
    elapsed_ms: int = Field(ge=100, le=3_600_000)
    outcome_status: Literal["FINISHED", "DNS", "DNF", "DSQ", "FALSE_START"] = "FINISHED"
    penalty_ms: int = Field(default=0, ge=0, le=600_000)
    sync_key: str | None = Field(default=None, max_length=128)


class ProposeRaceResultRequest(BaseModel):
    athlete_code: str = Field(min_length=3, max_length=32)
    athlete_name: str = Field(min_length=2, max_length=160)
    category: str = Field(min_length=2, max_length=80)
    position: int = Field(ge=1, le=500)
    official_time_ms: int = Field(ge=100, le=3_600_000)
    points: int = Field(default=0, ge=0, le=1000)
    outcome_status: Literal["FINISHED", "DNS", "DNF", "DSQ"] = "FINISHED"


class ResultCorrectionRequest(BaseModel):
    position: int = Field(ge=1, le=500)
    official_time_ms: int = Field(ge=100, le=3_600_000)
    points: int = Field(ge=0, le=1000)
    penalty_code: str | None = Field(default=None, max_length=32)
    reason: str = Field(min_length=4, max_length=300)


class ProtestCreateRequest(BaseModel):
    result_id: str
    reason: str = Field(min_length=5, max_length=1000)
    evidence_ref: str | None = Field(default=None, max_length=240)


class ProtestDecisionRequest(BaseModel):
    status: Literal["UNDER_REVIEW", "ACCEPTED", "REJECTED", "APPEALED_SUPER_ADMIN"]
    resolution_note: str = Field(min_length=3, max_length=1000)


# ---------- Helpers ----------


def _recompute_event_rankings(db: Session, event_id: uuid.UUID, rule_version: str | None) -> None:
    db.execute(delete(RankingSnapshot).where(RankingSnapshot.event_id == event_id))
    final_results = db.scalars(
        select(CompetitionResult)
        .where(
            CompetitionResult.event_id == event_id,
            CompetitionResult.result_status == "FINAL",
            CompetitionResult.qualification_confirmed.is_(True),
        )
        .order_by(CompetitionResult.category.asc(), CompetitionResult.position.asc())
    ).all()

    academy_totals: dict[tuple[str, str], dict[str, Any]] = {}
    indiv_rows: list[RankingSnapshot] = []

    for r in final_results:
        gold = 1 if r.position == 1 else 0
        silver = 1 if r.position == 2 else 0
        bronze = 1 if r.position == 3 else 0
        indiv_rows.append(
            RankingSnapshot(
                scope_type="INDIVIDUAL",
                event_id=event_id,
                subject_code=r.athlete_code,
                subject_name=r.athlete_name,
                category=r.category,
                points=r.points,
                gold=gold,
                silver=silver,
                bronze=bronze,
                rank_position=r.position,
                rulebook_version_code=rule_version,
            )
        )

        # Resolve athlete's academy affiliation for academy standings
        acad_name = "Independent / External"
        acad_code = "EXTERNAL"
        prof = db.scalar(
            select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == r.athlete_code)
        )
        if prof and prof.primary_academy_id:
            acad = db.get(Academy, prof.primary_academy_id)
            if acad:
                acad_name = acad.name
                acad_code = acad.code
        else:
            mem = db.scalar(select(Membership).where(Membership.user_code == r.athlete_code))
            if mem and mem.academy_name:
                acad_name = mem.academy_name
                acad_code = mem.academy_name[:24].upper().replace(" ", "_")

        key = (acad_code, r.category)
        if key not in academy_totals:
            academy_totals[key] = {
                "subject_code": acad_code,
                "subject_name": acad_name,
                "category": r.category,
                "points": 0,
                "gold": 0,
                "silver": 0,
                "bronze": 0,
            }
        academy_totals[key]["points"] += r.points
        academy_totals[key]["gold"] += gold
        academy_totals[key]["silver"] += silver
        academy_totals[key]["bronze"] += bronze

    for row in indiv_rows:
        db.add(row)

    sorted_acad = sorted(
        academy_totals.values(),
        key=lambda x: (-x["points"], -x["gold"], -x["silver"], -x["bronze"]),
    )
    for idx, agg in enumerate(sorted_acad, start=1):
        db.add(
            RankingSnapshot(
                scope_type="ACADEMY",
                event_id=event_id,
                subject_code=agg["subject_code"],
                subject_name=agg["subject_name"],
                category=agg["category"],
                points=agg["points"],
                gold=agg["gold"],
                silver=agg["silver"],
                bronze=agg["bronze"],
                rank_position=idx,
                rulebook_version_code=rule_version,
            )
        )


def _issue_certificate_for_result(
    db: Session,
    *,
    result: CompetitionResult,
    event_code: str,
    revoke_prior: bool = False,
) -> Certificate:
    if revoke_prior:
        priors = db.scalars(
            select(Certificate).where(
                Certificate.result_id == result.result_id,
                Certificate.status == "ACTIVE",
            )
        ).all()
        for p in priors:
            p.status = "REVOKED"
            p.revoked_reason = "Superseded by approved result correction"

    medal_map = {1: "GOLD", 2: "SILVER", 3: "BRONZE"}
    medal = medal_map.get(result.position, "PARTICIPATION")
    cert_code = f"IRSSPL-CERT-{secrets.randbelow(900000) + 100000}"
    claims = {
        "certificate_code": cert_code,
        "event_code": event_code,
        "athlete_code": result.athlete_code,
        "category": result.category,
        "medal": medal,
        "position": result.position,
    }
    encoded, sig = sign_card_payload(claims)
    cert = Certificate(
        certificate_code=cert_code,
        event_id=result.event_id,
        result_id=result.result_id,
        athlete_code=result.athlete_code,
        athlete_name=result.athlete_name,
        category=result.category,
        medal=medal,
        signed_qr_payload=encoded,
        qr_signature=sig,
        status="ACTIVE",
    )
    db.add(cert)
    return cert


# ---------- Category Templates & Event Setup (FR-EVT) ----------


@router.get("/category-templates")
def list_category_templates(
    _auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(CategoryTemplate).where(CategoryTemplate.is_active.is_(True)).order_by(CategoryTemplate.name)
    ).all()
    return [
        {
            "template_id": str(t.template_id),
            "template_code": t.template_code,
            "name": t.name,
            "age_group": t.age_group,
            "gender": t.gender,
            "skate_type": t.skate_type,
            "skill_level": t.skill_level,
            "default_distance_m": t.default_distance_m,
            "race_format": t.race_format,
        }
        for t in rows
    ]


@router.post("/category-templates", status_code=status.HTTP_201_CREATED)
def create_category_template(
    payload: CategoryTemplateCreateRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    code = payload.template_code.strip().upper()
    if db.scalar(select(CategoryTemplate).where(CategoryTemplate.template_code == code)) is not None:
        raise HTTPException(status_code=409, detail="Template code already exists.")

    tpl = CategoryTemplate(
        template_code=code,
        name=payload.name.strip(),
        age_group=payload.age_group.strip(),
        gender=payload.gender,
        skate_type=payload.skate_type,
        skill_level=payload.skill_level.strip(),
        default_distance_m=payload.default_distance_m,
        race_format=payload.race_format,
        created_by_account_id=auth.account.account_id,
    )
    db.add(tpl)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="CATEGORY_TEMPLATE_CREATED",
        entity_type="CATEGORY_TEMPLATE",
        entity_id=str(tpl.template_id),
        details={"template_code": tpl.template_code},
    )
    db.commit()
    return {"template_id": str(tpl.template_id), "template_code": tpl.template_code}


@router.post("/competitions/{event_id}/approve")
def approve_major_competition(
    event_id: str,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    comp = db.get(Competition, eid)
    if comp is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    comp.status = "APPROVED"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="MAJOR_COMPETITION_APPROVED",
        entity_type="COMPETITION",
        entity_id=str(comp.event_id),
        details={"event_code": comp.event_code},
    )
    db.commit()
    return {"event_id": str(comp.event_id), "status": comp.status}


@router.post("/competitions/{event_id}/publish")
def publish_competition(
    event_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    comp = db.get(Competition, eid)
    if comp is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    if comp.event_tier == "MAJOR" and comp.status not in ("APPROVED", "PUBLISHED") and auth.role_code != "SUPER_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "SUPER_ADMIN_APPROVAL_REQUIRED", "message": "Major events require Super Admin approval before publishing."},
        )

    comp.status = "PUBLISHED"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="COMPETITION_PUBLISHED",
        entity_type="COMPETITION",
        entity_id=str(comp.event_id),
        details={"event_code": comp.event_code},
    )
    db.commit()
    return {"event_id": str(comp.event_id), "status": comp.status}


@router.get("/competitions/{event_id}/categories")
def list_event_categories(
    event_id: str,
    _auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    rows = db.scalars(select(EventCategory).where(EventCategory.event_id == eid)).all()
    return [
        {
            "event_category_id": str(c.event_category_id),
            "category_name": c.category_name,
            "distance_m": c.distance_m,
            "race_format": c.race_format,
            "capacity": c.capacity,
            "entry_fee_minor": c.entry_fee_minor,
        }
        for c in rows
    ]


@router.post("/competitions/{event_id}/categories", status_code=status.HTTP_201_CREATED)
def add_event_category(
    event_id: str,
    payload: EventCategoryCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    if db.get(Competition, eid) is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    tpl_id = None
    if payload.template_id:
        try:
            tpl_id = uuid.UUID(payload.template_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail="Category template not found.") from exc

    cat = EventCategory(
        event_id=eid,
        template_id=tpl_id,
        category_name=payload.category_name.strip(),
        distance_m=payload.distance_m,
        race_format=payload.race_format,
        capacity=payload.capacity,
        entry_fee_minor=payload.entry_fee_minor,
    )
    db.add(cat)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_CATEGORY_ADDED",
        entity_type="EVENT_CATEGORY",
        entity_id=str(cat.event_category_id),
        details={"category_name": cat.category_name},
    )
    db.commit()
    return {"event_category_id": str(cat.event_category_id), "category_name": cat.category_name}


@router.get("/competitions/{event_id}/races")
def list_event_races(
    event_id: str,
    _auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    rows = db.scalars(
        select(Race).where(Race.event_id == eid).order_by(Race.scheduled_at.asc())
    ).all()
    return [
        {
            "race_id": str(r.race_id),
            "event_category_id": str(r.event_category_id),
            "stage": r.stage,
            "heat_number": r.heat_number,
            "track_name": r.track_name,
            "scheduled_at": r.scheduled_at.isoformat(),
            "status": r.status,
        }
        for r in rows
    ]


@router.post("/competitions/{event_id}/races", status_code=status.HTTP_201_CREATED)
def schedule_race(
    event_id: str,
    payload: RaceCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
        ecid = uuid.UUID(payload.event_category_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition or category not found.") from exc
    if db.get(Competition, eid) is None or db.get(EventCategory, ecid) is None:
        raise HTTPException(status_code=404, detail="Competition or category not found.")

    target_dt = _as_utc(payload.scheduled_at)
    existing = db.scalars(
        select(Race).where(
            Race.event_id == eid,
            Race.track_name == payload.track_name.strip(),
            Race.status != "CANCELLED",
        )
    ).all()
    for other in existing:
        diff_min = abs((_as_utc(other.scheduled_at) - target_dt).total_seconds()) / 60.0
        if diff_min < max(payload.rest_minutes, other.rest_minutes):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "SCHEDULE_CONFLICT",
                    "message": f"Track {payload.track_name} already has a race scheduled within {payload.rest_minutes} minutes.",
                },
            )

    race = Race(
        event_id=eid,
        event_category_id=ecid,
        stage=payload.stage,
        heat_number=payload.heat_number,
        track_name=payload.track_name.strip(),
        scheduled_at=target_dt,
        rest_minutes=payload.rest_minutes,
        status="SCHEDULED",
    )
    db.add(race)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RACE_SCHEDULED",
        entity_type="RACE",
        entity_id=str(race.race_id),
        details={"stage": race.stage, "track_name": race.track_name},
    )
    db.commit()
    return {"race_id": str(race.race_id), "status": race.status}


@router.post("/competitions/{event_id}/officials", status_code=status.HTTP_201_CREATED)
def assign_official(
    event_id: str,
    payload: OfficialAssignRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    if db.get(Competition, eid) is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    code = payload.user_code.strip()
    existing = db.scalar(
        select(OfficialAssignment).where(
            OfficialAssignment.event_id == eid,
            OfficialAssignment.user_code == code,
            OfficialAssignment.duty == payload.duty,
        )
    )
    if existing is not None:
        existing.status = "ACTIVE"
        db.commit()
        return {"official_id": str(existing.official_id), "duty": existing.duty}

    off = OfficialAssignment(
        event_id=eid,
        user_code=code,
        duty=payload.duty,
        assigned_by_account_id=auth.account.account_id,
        status="ACTIVE",
    )
    db.add(off)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="OFFICIAL_ASSIGNED",
        entity_type="OFFICIAL_ASSIGNMENT",
        entity_id=str(off.official_id),
        details={"user_code": code, "duty": payload.duty},
    )
    db.commit()
    return {"official_id": str(off.official_id), "duty": off.duty}


# ---------- CR-03 BYOC Accreditation & Association (FR-BYC) ----------


@router.post("/competitions/{event_id}/coaches", status_code=status.HTTP_201_CREATED)
def accredit_event_coach(
    event_id: str,
    payload: EventCoachCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    comp = db.get(Competition, eid)
    if comp is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    coach_code = payload.coach_code.strip()
    existing = db.scalar(
        select(EventCoach).where(
            EventCoach.event_id == eid, EventCoach.coach_code == coach_code
        )
    )
    if existing is not None:
        return {
            "event_coach_id": str(existing.event_coach_id),
            "credential_status": existing.credential_status,
        }

    # Verify external coach registration if EXTERNAL
    if payload.coach_source == "EXTERNAL":
        ext = db.scalar(
            select(ExternalRegistration).where(
                ExternalRegistration.accreditation_code == coach_code,
                ExternalRegistration.participant_type == "EXTERNAL_COACH",
            )
        )
        if ext is None and auth.role_code not in ("ADMIN", "SUPER_ADMIN"):
            raise HTTPException(
                status_code=422,
                detail="External coaches must register via external venue QR or be accredited by Admin.",
            )

    initial_status = (
        "ACTIVE"
        if (auth.role_code in ("ADMIN", "SUPER_ADMIN") and payload.safeguarding_verified)
        else "PENDING"
    )
    ec = EventCoach(
        event_id=eid,
        coach_code=coach_code,
        coach_name=payload.coach_name.strip(),
        coach_source=payload.coach_source,
        safeguarding_verified=payload.safeguarding_verified,
        credential_status=initial_status,
        expires_at=_as_utc(comp.ends_at) + timedelta(hours=24),
        verified_by_account_id=auth.account.account_id if initial_status == "ACTIVE" else None,
    )
    db.add(ec)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_COACH_REGISTERED",
        entity_type="EVENT_COACH",
        entity_id=str(ec.event_coach_id),
        details={"coach_code": coach_code, "coach_source": payload.coach_source, "status": initial_status},
    )
    db.commit()
    return {"event_coach_id": str(ec.event_coach_id), "credential_status": ec.credential_status}


@router.post("/event-coaches/{event_coach_id}/verify")
def verify_event_coach(
    event_coach_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        ecid = uuid.UUID(event_coach_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Event coach not found.") from exc
    ec = db.get(EventCoach, ecid)
    if ec is None:
        raise HTTPException(status_code=404, detail="Event coach not found.")
    ec.safeguarding_verified = True
    ec.credential_status = "ACTIVE"
    ec.verified_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_COACH_VERIFIED",
        entity_type="EVENT_COACH",
        entity_id=str(ec.event_coach_id),
        details={"coach_code": ec.coach_code},
    )
    db.commit()
    return {"event_coach_id": str(ec.event_coach_id), "credential_status": ec.credential_status}


@router.post("/event-coaches/{event_coach_id}/revoke")
def revoke_event_coach(
    event_coach_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        ecid = uuid.UUID(event_coach_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Event coach not found.") from exc
    ec = db.get(EventCoach, ecid)
    if ec is None:
        raise HTTPException(status_code=404, detail="Event coach not found.")
    ec.credential_status = "REVOKED"
    links = db.scalars(
        select(EntryCoachAssociation).where(EntryCoachAssociation.event_coach_id == ec.event_coach_id)
    ).all()
    for link in links:
        link.confirmation_status = "REVOKED"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_COACH_REVOKED",
        entity_type="EVENT_COACH",
        entity_id=str(ec.event_coach_id),
        details={"coach_code": ec.coach_code},
    )
    db.commit()
    return {"event_coach_id": str(ec.event_coach_id), "credential_status": ec.credential_status}


@router.post("/entries/{entry_id}/coach-associations", status_code=status.HTTP_201_CREATED)
def associate_entry_coach(
    entry_id: str,
    payload: EntryCoachLinkRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(entry_id)
        ecid = uuid.UUID(payload.event_coach_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Entry or Event Coach not found.") from exc
    entry = db.get(EventEntry, eid)
    ec = db.get(EventCoach, ecid)
    if entry is None or ec is None:
        raise HTTPException(status_code=404, detail="Entry or Event Coach not found.")

    # CR-03 invariant: enforce identical event_id on both sides
    if entry.event_id != ec.event_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "EVENT_MISMATCH",
                "message": "Coach association must belong to the same competition event.",
            },
        )
    if ec.credential_status in ("REVOKED", "EXPIRED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "COACH_CREDENTIAL_REVOKED", "message": "Selected event coach is revoked or expired."},
        )

    existing = db.scalar(
        select(EntryCoachAssociation).where(
            EntryCoachAssociation.entry_id == entry.entry_id,
            EntryCoachAssociation.event_coach_id == ec.event_coach_id,
        )
    )
    if existing is not None:
        return {"association_id": str(existing.association_id), "confirmation_status": existing.confirmation_status}

    assoc = EntryCoachAssociation(
        event_id=entry.event_id,
        entry_id=entry.entry_id,
        event_coach_id=ec.event_coach_id,
        confirmation_status="PENDING",
    )
    db.add(assoc)
    entry.coach_user_code = ec.coach_code
    entry.byoc_status = "PENDING_COACH"
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BYOC_ASSOCIATION_CREATED",
        entity_type="ENTRY_COACH",
        entity_id=str(assoc.association_id),
        details={"event_id": str(entry.event_id), "coach_code": ec.coach_code},
    )
    db.commit()
    return {"association_id": str(assoc.association_id), "confirmation_status": assoc.confirmation_status}


@router.post("/coach-associations/{association_id}/confirm")
def confirm_coach_association(
    association_id: str,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(association_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Association not found.") from exc
    assoc = db.get(EntryCoachAssociation, aid)
    if assoc is None:
        raise HTTPException(status_code=404, detail="Association not found.")
    ec = db.get(EventCoach, assoc.event_coach_id)
    if ec is None or ec.credential_status in ("REVOKED", "EXPIRED"):
        raise HTTPException(status_code=409, detail="Coach accreditation is not active.")
    if auth.role_code == "COACH" and ec.coach_code != auth.account.user_code:
        raise HTTPException(status_code=403, detail="Coach can only confirm own event associations.")

    assoc.confirmation_status = "CONFIRMED"
    assoc.confirmed_at = utcnow()
    entry = db.get(EventEntry, assoc.entry_id)
    if entry:
        entry.byoc_status = "COACH_CONFIRMED"
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BYOC_ASSOCIATION_CONFIRMED",
        entity_type="ENTRY_COACH",
        entity_id=str(assoc.association_id),
        details={"coach_code": ec.coach_code},
    )
    db.commit()
    return {"association_id": str(assoc.association_id), "confirmation_status": assoc.confirmation_status}


class AdminByocDecisionRequest(BaseModel):
    decision: Literal["COACH_CONFIRMED", "DECLINED"]


@router.get("/admin/byoc-requests")
def list_admin_byoc_requests(
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    entries = db.scalars(
        select(EventEntry)
        .where(EventEntry.coach_user_code.is_not(None))
        .order_by(EventEntry.created_at.desc())
    ).all()
    return [
        {
            "entry_id": str(e.entry_id),
            "event_id": str(e.event_id),
            "event_code": e.event_code,
            "athlete_user_code": e.athlete_user_code,
            "coach_user_code": e.coach_user_code,
            "category": e.category,
            "byoc_status": e.byoc_status,
            "status": e.status,
        }
        for e in entries
    ]


@router.post("/admin/byoc-requests/{entry_id}/decide")
def decide_admin_byoc_request(
    entry_id: str,
    payload: AdminByocDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(entry_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="BYOC entry not found.") from exc
    entry = db.get(EventEntry, eid)
    if entry is None:
        raise HTTPException(status_code=404, detail="BYOC entry not found.")
    entry.byoc_status = payload.decision
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="BYOC_ADMIN_DECISION",
        entity_type="EVENT_ENTRY",
        entity_id=str(entry.entry_id),
        details={
            "event_code": entry.event_code,
            "athlete_user_code": entry.athlete_user_code,
            "coach_user_code": entry.coach_user_code,
            "decision": payload.decision,
        },
    )
    db.commit()
    return {"entry_id": str(entry.entry_id), "byoc_status": entry.byoc_status}


# ---------- Bibs, Check-in & Official Race Timing (FR-RACE) ----------


@router.post("/entries/{entry_id}/bib", status_code=status.HTTP_201_CREATED)
def assign_event_bib(
    entry_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(entry_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Event entry not found.") from exc
    entry = db.get(EventEntry, eid)
    if entry is None:
        raise HTTPException(status_code=404, detail="Event entry not found.")

    existing = db.scalar(select(BibAllocation).where(BibAllocation.entry_id == entry.entry_id))
    if existing is not None:
        return {"bib_number": existing.bib_number, "bib_qr_token": existing.bib_qr_token}

    count = (
        db.scalar(
            select(func.count(BibAllocation.bib_id)).where(
                BibAllocation.event_id == entry.event_id
            )
        )
        or 0
    )
    bib_num = f"BIB-{count + 101:04d}"
    bib = BibAllocation(
        event_id=entry.event_id,
        entry_id=entry.entry_id,
        athlete_code=entry.athlete_user_code,
        bib_number=bib_num,
        bib_qr_token=secrets.token_urlsafe(16),
    )
    db.add(bib)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_BIB_ALLOCATED",
        entity_type="BIB_ALLOCATION",
        entity_id=str(bib.bib_id),
        details={"bib_number": bib_num, "athlete_code": entry.athlete_user_code},
    )
    db.commit()
    return {"bib_id": str(bib.bib_id), "bib_number": bib.bib_number, "bib_qr_token": bib.bib_qr_token}


@router.post("/events/{event_id}/checkins", status_code=status.HTTP_201_CREATED)
def record_event_checkin(
    event_id: str,
    payload: CheckinRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Competition not found.") from exc
    if db.get(Competition, eid) is None:
        raise HTTPException(status_code=404, detail="Competition not found.")

    if payload.sync_key:
        dup = db.scalar(select(EventCheckin).where(EventCheckin.sync_key == payload.sync_key))
        if dup is not None:
            return {"checkin_id": str(dup.checkin_id), "status": dup.status, "deduplicated": True}

    ref = payload.participant_ref.strip()
    if is_external_coach_context(auth):
        ensure_external_coach_event_scope(
            db,
            auth,
            event_id=eid,
            athlete_user_code=ref if payload.participant_type == "ATHLETE" else None,
        )
        if payload.participant_type == "COACH" and ref != auth.account.user_code:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="External coaches can only check in themselves or their associated athletes.",
            )
    if payload.participant_type == "COACH":
        ec = db.scalar(
            select(EventCoach).where(EventCoach.event_id == eid, EventCoach.coach_code == ref)
        )
        if ec is None or ec.credential_status == "REVOKED":
            raise HTTPException(status_code=403, detail="Coach is not accredited for this event.")

    chk = EventCheckin(
        event_id=eid,
        participant_type=payload.participant_type,
        participant_ref=ref,
        equipment_ok=payload.equipment_ok,
        status=payload.status,
        sync_key=payload.sync_key,
        checked_by_user_code=auth.account.user_code,
    )
    db.add(chk)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="EVENT_CHECKIN_RECORDED",
        entity_type="EVENT_CHECKIN",
        entity_id=str(chk.checkin_id),
        details={"participant_type": chk.participant_type, "participant_ref": ref},
    )
    db.commit()
    return {"checkin_id": str(chk.checkin_id), "status": chk.status, "deduplicated": False}


@router.post("/races/{race_id}/timings", status_code=status.HTTP_201_CREATED)
def record_official_race_timing(
    race_id: str,
    payload: OfficialRaceTimingRequest,
    auth: AuthContext = Depends(require_roles("COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(race_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Race not found.") from exc
    race = db.get(Race, rid)
    if race is None:
        raise HTTPException(status_code=404, detail="Race not found.")

    if auth.role_code == "COACH":
        if is_external_coach_context(auth):
            raise HTTPException(
                status_code=403,
                detail="External coaches cannot record official competition timings.",
            )
        appointed = db.scalar(
            select(OfficialAssignment).where(
                OfficialAssignment.event_id == race.event_id,
                OfficialAssignment.user_code == auth.account.user_code,
                OfficialAssignment.status == "ACTIVE",
            )
        )
        if appointed is None:
            raise HTTPException(
                status_code=403,
                detail="Only appointed event officials or Admins can record official race timings.",
            )

    if payload.sync_key:
        dup = db.scalar(select(RaceTiming).where(RaceTiming.sync_key == payload.sync_key))
        if dup is not None:
            return {"race_timing_id": str(dup.race_timing_id), "deduplicated": True}

    rt = RaceTiming(
        race_id=race.race_id,
        event_id=race.event_id,
        athlete_code=payload.athlete_code.strip(),
        official_user_code=auth.account.user_code,
        elapsed_ms=payload.elapsed_ms,
        outcome_status=payload.outcome_status,
        penalty_ms=payload.penalty_ms,
        sync_key=payload.sync_key,
    )
    db.add(rt)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="OFFICIAL_RACE_TIMING_RECORDED",
        entity_type="RACE_TIMING",
        entity_id=str(rt.race_timing_id),
        details={"athlete_code": rt.athlete_code, "elapsed_ms": rt.elapsed_ms, "outcome": rt.outcome_status},
    )
    db.commit()
    return {"race_timing_id": str(rt.race_timing_id), "outcome_status": rt.outcome_status, "deduplicated": False}


# ---------- Results, Corrections, Protests, Rankings & Certificates (FR-RES) ----------


@router.post("/races/{race_id}/results/propose", status_code=status.HTTP_201_CREATED)
def propose_race_result(
    race_id: str,
    payload: ProposeRaceResultRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(race_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Race not found.") from exc
    race = db.get(Race, rid)
    if race is None:
        raise HTTPException(status_code=404, detail="Race not found.")
    comp = db.get(Competition, race.event_id)
    assert comp is not None

    effective_points = 0 if payload.outcome_status == "DSQ" else payload.points
    res = CompetitionResult(
        event_id=race.event_id,
        athlete_code=payload.athlete_code.strip(),
        athlete_name=payload.athlete_name.strip(),
        category=payload.category.strip(),
        position=payload.position,
        official_time_ms=payload.official_time_ms,
        points=effective_points,
        result_status="PROVISIONAL",
        qualification_confirmed=False,  # Mandatory manual Admin confirmation (FR-RES)
    )
    db.add(res)
    db.flush()

    db.add(
        RaceResultVersion(
            result_id=res.result_id,
            version_number=1,
            position=res.position,
            official_time_ms=res.official_time_ms,
            points=res.points,
            result_status="PROVISIONAL",
            penalty_code=payload.outcome_status if payload.outcome_status != "FINISHED" else None,
            reason="Initial provisional proposal",
            rulebook_version_code=comp.rule_version_code,
            actor_user_code=auth.account.user_code,
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RESULT_PROPOSED",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={"athlete_code": res.athlete_code, "position": res.position},
    )
    db.commit()
    return {
        "result_id": str(res.result_id),
        "result_status": res.result_status,
        "qualification_confirmed": res.qualification_confirmed,
    }


@router.post("/results/{result_id}/verify")
def verify_and_finalize_result(
    result_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(result_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Result not found.") from exc
    res = db.get(CompetitionResult, rid)
    if res is None:
        raise HTTPException(status_code=404, detail="Result not found.")
    comp = db.get(Competition, res.event_id)
    assert comp is not None

    res.result_status = "FINAL"
    res.qualification_confirmed = True
    res.confirmed_by_account_id = auth.account.account_id

    max_ver = (
        db.scalar(
            select(func.max(RaceResultVersion.version_number)).where(
                RaceResultVersion.result_id == res.result_id
            )
        )
        or 0
    )
    db.add(
        RaceResultVersion(
            result_id=res.result_id,
            version_number=max_ver + 1,
            position=res.position,
            official_time_ms=res.official_time_ms,
            points=res.points,
            result_status="FINAL",
            reason="Verified final result & manual qualification confirmed",
            rulebook_version_code=comp.rule_version_code,
            actor_user_code=auth.account.user_code,
        )
    )

    _recompute_event_rankings(db, res.event_id, comp.rule_version_code)
    cert = _issue_certificate_for_result(db, result=res, event_code=comp.event_code, revoke_prior=True)
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RESULT_FINALIZED_AND_CERT_ISSUED",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={"certificate_code": cert.certificate_code, "medal": cert.medal},
    )
    db.commit()
    return {
        "result_id": str(res.result_id),
        "result_status": res.result_status,
        "qualification_confirmed": res.qualification_confirmed,
        "certificate_code": cert.certificate_code,
        "medal": cert.medal,
    }


@router.post("/results/{result_id}/corrections")
def correct_final_result(
    result_id: str,
    payload: ResultCorrectionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(result_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Result not found.") from exc
    res = db.get(CompetitionResult, rid)
    if res is None:
        raise HTTPException(status_code=404, detail="Result not found.")
    comp = db.get(Competition, res.event_id)
    assert comp is not None

    res.position = payload.position
    res.official_time_ms = payload.official_time_ms
    res.points = payload.points
    res.result_status = "FINAL"
    res.qualification_confirmed = True
    res.confirmed_by_account_id = auth.account.account_id

    max_ver = (
        db.scalar(
            select(func.max(RaceResultVersion.version_number)).where(
                RaceResultVersion.result_id == res.result_id
            )
        )
        or 0
    )
    new_ver = max_ver + 1
    db.add(
        RaceResultVersion(
            result_id=res.result_id,
            version_number=new_ver,
            position=res.position,
            official_time_ms=res.official_time_ms,
            points=res.points,
            result_status="FINAL",
            penalty_code=payload.penalty_code,
            reason=payload.reason.strip(),
            rulebook_version_code=comp.rule_version_code,
            actor_user_code=auth.account.user_code,
        )
    )

    _recompute_event_rankings(db, res.event_id, comp.rule_version_code)
    new_cert = _issue_certificate_for_result(db, result=res, event_code=comp.event_code, revoke_prior=True)
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="RESULT_CORRECTED_RECALCULATED",
        entity_type="COMPETITION_RESULT",
        entity_id=str(res.result_id),
        details={"version": new_ver, "new_certificate_code": new_cert.certificate_code},
    )
    db.commit()
    return {
        "result_id": str(res.result_id),
        "version": new_ver,
        "certificate_code": new_cert.certificate_code,
        "medal": new_cert.medal,
    }


@router.post("/protests", status_code=status.HTTP_201_CREATED)
def submit_protest(
    payload: ProtestCreateRequest,
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(payload.result_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Result not found.") from exc
    res = db.get(CompetitionResult, rid)
    if res is None:
        raise HTTPException(status_code=404, detail="Result not found.")

    pr = Protest(
        event_id=res.event_id,
        result_id=res.result_id,
        submitted_by_user_code=auth.account.user_code,
        reason=payload.reason.strip(),
        evidence_ref=payload.evidence_ref.strip() if payload.evidence_ref else None,
        status="SUBMITTED",
    )
    db.add(pr)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PROTEST_SUBMITTED",
        entity_type="PROTEST",
        entity_id=str(pr.protest_id),
        details={"result_id": str(res.result_id)},
    )
    db.commit()
    return {"protest_id": str(pr.protest_id), "status": pr.status}


@router.get("/protests")
def list_protests(
    auth: AuthContext = Depends(require_roles("STUDENT", "COACH", "ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(Protest).order_by(Protest.created_at.desc())
    if auth.role_code in ("STUDENT", "COACH"):
        stmt = stmt.where(Protest.submitted_by_user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    return [
        {
            "protest_id": str(p.protest_id),
            "event_id": str(p.event_id),
            "result_id": str(p.result_id),
            "submitted_by_user_code": p.submitted_by_user_code,
            "reason": p.reason,
            "status": p.status,
            "resolution_note": p.resolution_note,
        }
        for p in rows
    ]


@router.post("/protests/{protest_id}/decision")
def decide_protest(
    protest_id: str,
    payload: ProtestDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        pid = uuid.UUID(protest_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Protest not found.") from exc
    pr = db.get(Protest, pid)
    if pr is None:
        raise HTTPException(status_code=404, detail="Protest not found.")
    if pr.status == "APPEALED_SUPER_ADMIN" and auth.role_code != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Appealed protests require Super Admin resolution.")

    pr.status = payload.status
    pr.resolution_note = payload.resolution_note.strip()
    pr.resolved_by_user_code = auth.account.user_code
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PROTEST_DECIDED",
        entity_type="PROTEST",
        entity_id=str(pr.protest_id),
        details={"status": pr.status},
    )
    db.commit()
    return {"protest_id": str(pr.protest_id), "status": pr.status}


# ---------- Public Approved Competitions, Results, Rankings & Certificates ----------


@router.get("/public/competitions")
def public_list_competitions(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Competition)
        .where(Competition.status.in_(["SCHEDULED", "APPROVED", "PUBLISHED"]))
        .order_by(Competition.starts_at.asc())
    ).all()
    return [
        {
            "event_id": str(c.event_id),
            "event_code": c.event_code,
            "title": c.title,
            "venue": c.venue,
            "event_tier": c.event_tier,
            "starts_at": c.starts_at.isoformat(),
            "ends_at": c.ends_at.isoformat(),
            "status": c.status,
        }
        for c in rows
    ]


@router.get("/public/results")
def public_list_final_results(
    event_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = (
        select(CompetitionResult)
        .where(
            CompetitionResult.result_status == "FINAL",
            CompetitionResult.qualification_confirmed.is_(True),
        )
        .order_by(CompetitionResult.position.asc())
    )
    if event_id:
        try:
            stmt = stmt.where(CompetitionResult.event_id == uuid.UUID(event_id))
        except ValueError:
            return []
    rows = db.scalars(stmt).all()
    return [
        {
            "result_id": str(r.result_id),
            "event_id": str(r.event_id),
            "athlete_code": r.athlete_code,
            "athlete_name": r.athlete_name,
            "category": r.category,
            "position": r.position,
            "official_time_ms": r.official_time_ms,
            "points": r.points,
        }
        for r in rows
    ]


@router.get("/public/rankings")
def public_list_rankings(
    scope_type: Literal["INDIVIDUAL", "ACADEMY"] = Query(default="INDIVIDUAL"),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(RankingSnapshot)
        .where(RankingSnapshot.scope_type == scope_type)
        .order_by(RankingSnapshot.rank_position.asc(), RankingSnapshot.points.desc())
    ).all()
    return [
        {
            "ranking_id": str(r.ranking_id),
            "scope_type": r.scope_type,
            "subject_code": r.subject_code,
            "subject_name": r.subject_name,
            "category": r.category,
            "points": r.points,
            "gold": r.gold,
            "silver": r.silver,
            "bronze": r.bronze,
            "rank_position": r.rank_position,
        }
        for r in rows
    ]


@router.get("/public/certificates/{certificate_code}")
def public_verify_certificate(
    certificate_code: str, db: Session = Depends(get_db)
) -> dict[str, Any]:
    cert = db.scalar(
        select(Certificate).where(Certificate.certificate_code == certificate_code.strip().upper())
    )
    if cert is None:
        raise HTTPException(status_code=404, detail="Certificate not found.")
    return {
        "valid": cert.status == "ACTIVE",
        "certificate_code": cert.certificate_code,
        "athlete_code": cert.athlete_code,
        "athlete_name": cert.athlete_name,
        "category": cert.category,
        "medal": cert.medal,
        "status": cert.status,
        "revoked_reason": cert.revoked_reason,
        "issued_at": cert.issued_at.isoformat(),
    }


def _guardian_linked_athlete_codes(db: Session, auth: AuthContext) -> set[str]:
    person = db.get(Person, auth.account.person_id)
    email = (person.email if person and person.email else "").strip().lower()
    links = db.scalars(
        select(GuardianLink).where(
            GuardianLink.verification_status == "VERIFIED",
            or_(
                GuardianLink.guardian_account_id == auth.account.account_id,
                GuardianLink.guardian_email == email,
            ),
        )
    ).all()
    codes: set[str] = set()
    for link in links:
        child = db.scalar(
            select(Account).where(Account.person_id == link.athlete_person_id)
        )
        if child is not None:
            codes.add(child.user_code)
    return codes


@router.get("/certificates/me")
def list_my_certificates(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(Certificate).order_by(Certificate.issued_at.desc())
    if auth.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        allowed_codes = {auth.account.user_code} | _guardian_linked_athlete_codes(db, auth)
        stmt = stmt.where(Certificate.athlete_code.in_(sorted(allowed_codes)))
    certs = db.scalars(stmt.limit(100)).all()
    return [
        {
            "certificate_id": str(c.certificate_id),
            "certificate_code": c.certificate_code,
            "event_id": str(c.event_id),
            "athlete_code": c.athlete_code,
            "athlete_name": c.athlete_name,
            "category": c.category,
            "medal": c.medal,
            "status": c.status,
            "revoked_reason": c.revoked_reason,
            "issued_at": c.issued_at.isoformat(),
            "download_pdf_url": f"/api/v1/certificates/{c.certificate_code}/export?format=pdf",
        }
        for c in certs
    ]


@router.get("/certificates/{certificate_code}/export")
def export_certificate_pdf(
    certificate_code: str,
    format: Literal["pdf"] = Query(default="pdf"),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> Response:
    _ = format
    cert = db.scalar(
        select(Certificate).where(Certificate.certificate_code == certificate_code.strip().upper())
    )
    if cert is None:
        raise HTTPException(status_code=404, detail="Certificate not found.")
    if auth.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        allowed_codes = {auth.account.user_code} | _guardian_linked_athlete_codes(db, auth)
        if cert.athlete_code not in allowed_codes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to export this certificate.",
            )
    comp = db.get(Competition, cert.event_id)
    pdf_bytes = render_certificate_pdf(
        {
            "certificate_code": cert.certificate_code,
            "athlete_code": cert.athlete_code,
            "athlete_name": cert.athlete_name,
            "event_title": comp.title if comp else "IRSSPL Official Competition",
            "category": cert.category,
            "medal": cert.medal,
            "status": cert.status,
            "issued_at": cert.issued_at.isoformat(),
            "signed_qr_payload": cert.signed_qr_payload,
            "qr_signature": cert.qr_signature,
        }
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{cert.certificate_code}.pdf"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
