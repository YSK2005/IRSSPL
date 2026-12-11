from __future__ import annotations

import asyncio
import csv
import io
import json
import uuid
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, get_current_auth, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.admin_ops import Batch, Competition, CompetitionResult
from app.models.com_prv_off import (
    LegalHold,
    Notification,
    NotificationPreference,
    PolicyVersion,
    PrivacyRequest,
    PublicAnnouncement,
    SyncOperation,
)
from app.models.evt_res import EventCheckin, OfficialAssignment, RaceTiming
from app.models.iam import Account
from app.models.student_portal import AttendanceRecord, Membership, TimingRecord
from app.services.coach_scope import (
    assert_coach_can_access_athlete,
    assert_coach_can_access_attendance,
)
from app.services.iam_service import record_audit

router = APIRouter(tags=["communication-privacy-offline"])


# ---------- Schemas ----------


class AnnouncementCreateRequest(BaseModel):
    slug: str = Field(min_length=3, max_length=80)
    title: str = Field(min_length=3, max_length=200)
    summary: str = Field(min_length=5, max_length=400)
    body: str = Field(min_length=5, max_length=5000)
    category: Literal["NEWS", "COMPETITION", "RULEBOOK", "SAFETY"] = "NEWS"


class NotificationDispatchRequest(BaseModel):
    target_user_code: str = Field(min_length=4, max_length=32)
    channel: Literal["IN_APP", "EMAIL", "WEB_PUSH"] = "IN_APP"
    event_key: str = Field(min_length=3, max_length=128)
    title: str = Field(min_length=2, max_length=160)
    message: str = Field(min_length=2, max_length=500)


class NotificationPrefUpdateRequest(BaseModel):
    email_enabled: bool
    web_push_enabled: bool


class PolicyCreateRequest(BaseModel):
    policy_type: Literal["PRIVACY", "TERMS", "SAFEGUARDING", "MEDIA_CONSENT"]
    version_code: str = Field(min_length=2, max_length=24)
    title: str = Field(min_length=3, max_length=200)
    content: str = Field(min_length=10, max_length=10000)


class LegalHoldCreateRequest(BaseModel):
    user_code: str = Field(min_length=4, max_length=32)
    reason: str = Field(min_length=4, max_length=400)


class PrivacyRequestCreate(BaseModel):
    request_type: Literal["DATA_EXPORT", "CORRECTION", "DELETION", "CONSENT_WITHDRAWAL"]
    details: str = Field(min_length=4, max_length=500)


class PrivacyDecisionRequest(BaseModel):
    decision: Literal["COMPLETED", "REJECTED"]
    decision_note: str = Field(min_length=3, max_length=500)


class SyncOperationInput(BaseModel):
    device_id: str = Field(min_length=2, max_length=64)
    idempotency_key: str = Field(min_length=4, max_length=128)
    entity_type: Literal["ATTENDANCE", "TIMING_SESSION", "RACE_TIMING", "EVENT_CHECKIN"]
    entity_id: str | None = Field(default=None, max_length=64)
    expected_version: int = Field(default=1, ge=1)
    payload: dict[str, Any]


class ConflictResolveRequest(BaseModel):
    resolution: Literal["ACCEPT_OFFLINE", "KEEP_SERVER"]
    note: str = Field(min_length=3, max_length=300)


# ---------- FR-COM Public CMS, Notifications & Exports ----------


@router.get("/public/announcements")
def list_public_announcements(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(PublicAnnouncement)
        .where(PublicAnnouncement.status == "PUBLISHED")
        .order_by(PublicAnnouncement.published_at.desc())
    ).all()
    return [
        {
            "announcement_id": str(a.announcement_id),
            "slug": a.slug,
            "title": a.title,
            "summary": a.summary,
            "body": a.body,
            "category": a.category,
            "published_at": a.published_at.isoformat() if a.published_at else None,
        }
        for a in rows
    ]


@router.post("/announcements", status_code=status.HTTP_201_CREATED)
def create_announcement(
    payload: AnnouncementCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    slug = payload.slug.strip().lower()
    if db.scalar(select(PublicAnnouncement).where(PublicAnnouncement.slug == slug)):
        raise HTTPException(status_code=409, detail="Announcement slug already exists.")
    ann = PublicAnnouncement(
        slug=slug,
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        body=payload.body.strip(),
        category=payload.category,
        status="DRAFT",
        created_by_account_id=auth.account.account_id,
    )
    db.add(ann)
    db.commit()
    return {"announcement_id": str(ann.announcement_id), "slug": ann.slug, "status": ann.status}


@router.post("/announcements/{announcement_id}/publish")
def publish_announcement(
    announcement_id: str,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        aid = uuid.UUID(announcement_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Announcement not found.") from exc
    ann = db.get(PublicAnnouncement, aid)
    if ann is None:
        raise HTTPException(status_code=404, detail="Announcement not found.")
    ann.status = "PUBLISHED"
    ann.published_at = utcnow()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="ANNOUNCEMENT_PUBLISHED",
        entity_type="PUBLIC_ANNOUNCEMENT",
        entity_id=str(ann.announcement_id),
        details={"slug": ann.slug},
    )
    db.commit()
    return {"announcement_id": str(ann.announcement_id), "status": ann.status}


@router.get("/notifications")
def list_my_notifications(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Notification)
        .where(Notification.account_id == auth.account.account_id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).all()
    return [
        {
            "notification_id": str(n.notification_id),
            "channel": n.channel,
            "event_key": n.event_key,
            "title": n.title,
            "message": n.message,
            "status": n.status,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.post("/notifications", status_code=status.HTTP_201_CREATED)
def dispatch_notification(
    payload: NotificationDispatchRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    acc = db.scalar(select(Account).where(Account.user_code == payload.target_user_code.strip()))
    if acc is None:
        raise HTTPException(status_code=404, detail="Target account not found.")

    dup = db.scalar(
        select(Notification).where(
            Notification.account_id == acc.account_id,
            Notification.channel == payload.channel,
            Notification.event_key == payload.event_key.strip(),
        )
    )
    if dup is not None:
        return {"notification_id": str(dup.notification_id), "deduplicated": True}

    notif = Notification(
        account_id=acc.account_id,
        user_code=acc.user_code,
        channel=payload.channel,
        event_key=payload.event_key.strip(),
        title=payload.title.strip(),
        message=payload.message.strip(),
        status="DELIVERED",
    )
    db.add(notif)
    db.commit()
    return {"notification_id": str(notif.notification_id), "deduplicated": False}


@router.patch("/notification-preferences")
def update_notification_preferences(
    payload: NotificationPrefUpdateRequest,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    pref = db.scalar(
        select(NotificationPreference).where(
            NotificationPreference.user_code == auth.account.user_code
        )
    )
    if pref is None:
        pref = NotificationPreference(
            user_code=auth.account.user_code,
            email_enabled=payload.email_enabled,
            web_push_enabled=payload.web_push_enabled,
        )
        db.add(pref)
    else:
        pref.email_enabled = payload.email_enabled
        pref.web_push_enabled = payload.web_push_enabled
    db.commit()
    return {
        "user_code": pref.user_code,
        "email_enabled": pref.email_enabled,
        "web_push_enabled": pref.web_push_enabled,
        "essential_alerts_locked": pref.essential_alerts_locked,
    }


@router.get("/reports/export")
def export_scoped_csv_report(
    report_type: Literal["ATTENDANCE", "RESULTS", "MEMBERSHIPS"] = Query(default="RESULTS"),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> Response:
    if report_type == "MEMBERSHIPS" and auth.role_code not in ("ADMIN", "SUPER_ADMIN"):
        raise HTTPException(status_code=403, detail="Organization membership export requires Admin.")

    buf = io.StringIO()
    writer = csv.writer(buf)

    if report_type == "ATTENDANCE":
        writer.writerow(["user_code", "batch_name", "session_date", "status"])
        stmt = select(AttendanceRecord).order_by(AttendanceRecord.session_date.desc())
        if auth.role_code == "STUDENT":
            stmt = stmt.where(AttendanceRecord.user_code == auth.account.user_code)
        for row in db.scalars(stmt).all():
            writer.writerow([row.user_code, row.batch_name, row.session_date.isoformat(), row.status])
    elif report_type == "MEMBERSHIPS":
        writer.writerow(["user_code", "member_type", "academy_name", "status", "valid_until"])
        for m in db.scalars(select(Membership)).all():
            writer.writerow(
                [
                    m.user_code,
                    m.member_type,
                    m.academy_name or "",
                    m.status,
                    m.valid_until.isoformat() if m.valid_until else "",
                ]
            )
    else:
        writer.writerow(["athlete_code", "athlete_name", "category", "position", "official_time_ms", "status"])
        stmt = select(CompetitionResult).where(CompetitionResult.result_status == "FINAL")
        if auth.role_code == "STUDENT":
            stmt = stmt.where(CompetitionResult.athlete_code == auth.account.user_code)
        for r in db.scalars(stmt).all():
            writer.writerow(
                [r.athlete_code, r.athlete_name, r.category, r.position, r.official_time_ms, r.result_status]
            )

    return Response(
        content=buf.getvalue().encode("utf-8"),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="irsspl-{report_type.lower()}.csv"'},
    )


# ---------- FR-PRV Policies, Legal Holds & Privacy Requests ----------


@router.get("/policies/current")
def get_current_policies(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(PolicyVersion).where(PolicyVersion.status == "EFFECTIVE")
    ).all()
    return [
        {
            "policy_version_id": str(p.policy_version_id),
            "policy_type": p.policy_type,
            "version_code": p.version_code,
            "title": p.title,
            "content": p.content,
            "effective_at": p.effective_at.isoformat(),
        }
        for p in rows
    ]


@router.post("/policies", status_code=status.HTTP_201_CREATED)
def publish_policy_version(
    payload: PolicyCreateRequest,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    priors = db.scalars(
        select(PolicyVersion).where(
            PolicyVersion.policy_type == payload.policy_type,
            PolicyVersion.status == "EFFECTIVE",
        )
    ).all()
    for pr in priors:
        pr.status = "SUPERSEDED"

    pv = PolicyVersion(
        policy_type=payload.policy_type,
        version_code=payload.version_code.strip(),
        title=payload.title.strip(),
        content=payload.content.strip(),
        status="EFFECTIVE",
    )
    db.add(pv)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="POLICY_PUBLISHED",
        entity_type="POLICY_VERSION",
        entity_id=str(pv.policy_version_id),
        details={"policy_type": pv.policy_type, "version_code": pv.version_code},
    )
    db.commit()
    return {"policy_version_id": str(pv.policy_version_id), "status": pv.status}


@router.post("/legal-holds", status_code=status.HTTP_201_CREATED)
def place_legal_hold(
    payload: LegalHoldCreateRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    hold = LegalHold(
        user_code=payload.user_code.strip(),
        reason=payload.reason.strip(),
        status="ACTIVE",
        placed_by_account_id=auth.account.account_id,
    )
    db.add(hold)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="LEGAL_HOLD_PLACED",
        entity_type="LEGAL_HOLD",
        entity_id=str(hold.hold_id),
        details={"user_code": hold.user_code},
    )
    db.commit()
    return {"hold_id": str(hold.hold_id), "status": hold.status}


@router.post("/legal-holds/{hold_id}/release")
def release_legal_hold(
    hold_id: str,
    auth: AuthContext = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        hid = uuid.UUID(hold_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Legal hold not found.") from exc
    hold = db.get(LegalHold, hid)
    if hold is None:
        raise HTTPException(status_code=404, detail="Legal hold not found.")
    hold.status = "RELEASED"
    hold.released_at = utcnow()
    db.commit()
    return {"hold_id": str(hold.hold_id), "status": hold.status}


@router.get("/privacy/requests")
def list_privacy_requests(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(PrivacyRequest).order_by(PrivacyRequest.created_at.desc())
    if auth.role_code not in ("ADMIN", "SUPER_ADMIN"):
        stmt = stmt.where(PrivacyRequest.user_code == auth.account.user_code)
    rows = db.scalars(stmt).all()
    return [
        {
            "request_id": str(r.request_id),
            "user_code": r.user_code,
            "request_type": r.request_type,
            "details": r.details,
            "status": r.status,
            "decision_note": r.decision_note,
        }
        for r in rows
    ]


@router.post("/privacy/requests", status_code=status.HTTP_201_CREATED)
def submit_privacy_request(
    payload: PrivacyRequestCreate,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    req = PrivacyRequest(
        user_code=auth.account.user_code,
        request_type=payload.request_type,
        details=payload.details.strip(),
        status="SUBMITTED",
    )
    db.add(req)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PRIVACY_REQUEST_SUBMITTED",
        entity_type="PRIVACY_REQUEST",
        entity_id=str(req.request_id),
        details={"request_type": req.request_type},
    )
    db.commit()
    return {"request_id": str(req.request_id), "status": req.status}


@router.post("/privacy/requests/{request_id}/decision")
def decide_privacy_request(
    request_id: str,
    payload: PrivacyDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        rid = uuid.UUID(request_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Privacy request not found.") from exc
    req = db.get(PrivacyRequest, rid)
    if req is None:
        raise HTTPException(status_code=404, detail="Privacy request not found.")

    if req.request_type == "DELETION" and payload.decision == "COMPLETED":
        active_hold = db.scalar(
            select(LegalHold).where(
                LegalHold.user_code == req.user_code, LegalHold.status == "ACTIVE"
            )
        )
        if active_hold is not None:
            req.status = "REFUSED_LEGAL_HOLD"
            req.decision_note = f"Blocked by active legal hold: {active_hold.reason}"
            req.decided_by_account_id = auth.account.account_id
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "LEGAL_HOLD_ACTIVE",
                    "message": "Deletion blocked while an active legal hold applies.",
                },
            )

    req.status = payload.decision
    req.decision_note = payload.decision_note.strip()
    req.decided_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="PRIVACY_REQUEST_DECIDED",
        entity_type="PRIVACY_REQUEST",
        entity_id=str(req.request_id),
        details={"status": req.status},
    )
    db.commit()
    return {"request_id": str(req.request_id), "status": req.status}


# ---------- FR-OFF Offline PWA Sync Queue & Conflict Review ----------


@router.get("/sync/bootstrap")
def get_offline_bootstrap(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batches = db.scalars(select(Batch).where(Batch.status == "ACTIVE")).all()
    if auth.role_code == "COACH":
        batches = [b for b in batches if b.coach_user_code == auth.account.user_code]
    comps = db.scalars(
        select(Competition).where(Competition.status.in_(["SCHEDULED", "APPROVED", "PUBLISHED"]))
    ).all()
    return {
        "user_code": auth.account.user_code,
        "role": auth.role_code,
        "synced_at": utcnow().isoformat(),
        "batches": [
            {"batch_id": str(b.batch_id), "name": b.name, "schedule_summary": b.schedule_summary}
            for b in batches
        ],
        "competitions": [
            {"event_id": str(c.event_id), "event_code": c.event_code, "title": c.title}
            for c in comps
        ],
    }


@router.post("/sync/operations")
def submit_offline_sync_operation(
    payload: SyncOperationInput,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    existing = db.scalar(
        select(SyncOperation).where(
            SyncOperation.account_id == auth.account.account_id,
            SyncOperation.idempotency_key == payload.idempotency_key.strip(),
        )
    )
    if existing is not None:
        return {
            "operation_id": str(existing.operation_id),
            "status": existing.status,
            "conflict_reason": existing.conflict_reason,
            "deduplicated": True,
        }

    op_status = "ACCEPTED"
    conflict_reason: str | None = None

    if payload.entity_type == "ATTENDANCE":
        if auth.role_code not in ("COACH", "ADMIN", "SUPER_ADMIN"):
            raise HTTPException(status_code=403, detail="Not permitted to sync attendance.")
        user_code = str(payload.payload.get("user_code") or "").strip()
        batch_name = str(payload.payload.get("batch_name") or "").strip()
        assert_coach_can_access_attendance(
            db,
            auth,
            athlete_user_code=user_code,
            batch_name=batch_name,
        )
        sess_date_str = str(payload.payload.get("session_date") or date.today().isoformat())
        sess_date = date.fromisoformat(sess_date_str)
        dup_att = db.scalar(
            select(AttendanceRecord).where(
                AttendanceRecord.user_code == user_code,
                AttendanceRecord.batch_name == batch_name,
                AttendanceRecord.session_date == sess_date,
            )
        )
        if dup_att is not None:
            op_status = "CONFLICT"
            conflict_reason = "Attendance already recorded on server for this athlete/batch/date."
        else:
            db.add(
                AttendanceRecord(
                    user_code=user_code,
                    batch_name=batch_name,
                    session_date=sess_date,
                    status=str(payload.payload.get("status") or "PRESENT"),
                )
            )

    elif payload.entity_type == "TIMING_SESSION":
        if auth.role_code not in ("COACH", "ADMIN", "SUPER_ADMIN"):
            raise HTTPException(status_code=403, detail="Not permitted to sync training timing.")
        athlete_code_val = str(payload.payload.get("athlete_user_code") or "").strip()
        assert_coach_can_access_athlete(
            db,
            auth,
            athlete_user_code=athlete_code_val,
        )
        db.add(
            TimingRecord(
                user_code=athlete_code_val,
                session_label=str(payload.payload.get("session_label") or "Offline Session"),
                distance_m=int(payload.payload.get("distance_m") or 300),
                elapsed_ms=int(payload.payload.get("elapsed_ms") or 1000),
                is_official=False,
            )
        )

    elif payload.entity_type == "EVENT_CHECKIN":
        if auth.role_code not in ("COACH", "ADMIN", "SUPER_ADMIN"):
            raise HTTPException(status_code=403, detail="Not permitted to sync event check-in.")
        event_id_str = str(payload.payload.get("event_id") or payload.entity_id or "").strip()
        participant_ref = str(
            payload.payload.get("participant_ref") or payload.payload.get("athlete_code") or ""
        ).strip()
        participant_type = str(payload.payload.get("participant_type") or "ATHLETE").strip().upper()
        if not event_id_str or not participant_ref:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="event_id and participant_ref are required for EVENT_CHECKIN sync.",
            )
        try:
            eid = uuid.UUID(event_id_str)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="Invalid event_id UUID.") from exc

        if auth.role_code == "COACH":
            appointed = db.scalar(
                select(OfficialAssignment).where(
                    OfficialAssignment.event_id == eid,
                    OfficialAssignment.user_code == auth.account.user_code,
                    OfficialAssignment.status == "ACTIVE",
                )
            )
            if appointed is None:
                op = SyncOperation(
                    account_id=auth.account.account_id,
                    device_id=payload.device_id.strip(),
                    idempotency_key=payload.idempotency_key.strip(),
                    entity_type=payload.entity_type,
                    entity_id=payload.entity_id,
                    expected_version=payload.expected_version,
                    payload=payload.payload,
                    status="REJECTED",
                    conflict_reason="Official assignment revoked or missing on reconnect.",
                )
                db.add(op)
                db.commit()
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Official permission revoked; offline event check-in rejected.",
                )

        existing_ck = db.scalar(
            select(EventCheckin).where(
                EventCheckin.event_id == eid,
                EventCheckin.participant_ref == participant_ref,
                EventCheckin.participant_type == participant_type,
            )
        )
        if existing_ck is not None:
            op_status = "CONFLICT"
            conflict_reason = "Event check-in already recorded on server; routed to conflict queue."
        else:
            db.add(
                EventCheckin(
                    event_id=eid,
                    participant_type=participant_type,
                    participant_ref=participant_ref,
                    equipment_ok=bool(payload.payload.get("equipment_ok", True)),
                    status=str(payload.payload.get("status") or "PRESENT"),
                    sync_key=payload.idempotency_key.strip(),
                    checked_by_user_code=auth.account.user_code,
                )
            )

    elif payload.entity_type == "RACE_TIMING":
        race_id_str = str(payload.payload.get("race_id") or payload.entity_id or "")
        event_id_str = str(payload.payload.get("event_id") or "")
        athlete_code = str(payload.payload.get("athlete_code") or "").strip()
        if auth.role_code not in ("COACH", "ADMIN", "SUPER_ADMIN"):
            raise HTTPException(status_code=403, detail="Not permitted to sync official race timing.")
        if auth.role_code == "COACH" and event_id_str:
            appointed = db.scalar(
                select(OfficialAssignment).where(
                    OfficialAssignment.event_id == uuid.UUID(event_id_str),
                    OfficialAssignment.user_code == auth.account.user_code,
                    OfficialAssignment.status == "ACTIVE",
                )
            )
            if appointed is None:
                op = SyncOperation(
                    account_id=auth.account.account_id,
                    device_id=payload.device_id,
                    idempotency_key=payload.idempotency_key.strip(),
                    entity_type=payload.entity_type,
                    entity_id=payload.entity_id,
                    expected_version=payload.expected_version,
                    payload=payload.payload,
                    status="REJECTED",
                    conflict_reason="Official assignment revoked or missing on reconnect.",
                )
                db.add(op)
                db.commit()
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Official permission revoked; offline official timing rejected.",
                )

        if race_id_str and event_id_str:
            rid = uuid.UUID(race_id_str)
            eid = uuid.UUID(event_id_str)
            existing_rt = db.scalar(
                select(RaceTiming).where(
                    RaceTiming.race_id == rid, RaceTiming.athlete_code == athlete_code
                )
            )
            if existing_rt is not None:
                op_status = "CONFLICT"
                conflict_reason = "Official race timing already exists on server; routed to Admin conflict queue."
            else:
                db.add(
                    RaceTiming(
                        race_id=rid,
                        event_id=eid,
                        athlete_code=athlete_code,
                        official_user_code=auth.account.user_code,
                        elapsed_ms=int(payload.payload.get("elapsed_ms") or 1000),
                        outcome_status=str(payload.payload.get("outcome_status") or "FINISHED"),
                        sync_key=payload.idempotency_key.strip(),
                    )
                )

    op = SyncOperation(
        account_id=auth.account.account_id,
        device_id=payload.device_id.strip(),
        idempotency_key=payload.idempotency_key.strip(),
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        expected_version=payload.expected_version,
        payload=payload.payload,
        status=op_status,
        conflict_reason=conflict_reason,
    )
    db.add(op)
    db.flush()
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="OFFLINE_SYNC_PROCESSED",
        entity_type="SYNC_OPERATION",
        entity_id=str(op.operation_id),
        details={"entity_type": op.entity_type, "status": op.status},
    )
    db.commit()
    return {
        "operation_id": str(op.operation_id),
        "status": op.status,
        "conflict_reason": op.conflict_reason,
        "deduplicated": False,
    }


@router.get("/sync/conflicts")
def list_sync_conflicts(
    _auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(SyncOperation)
        .where(SyncOperation.status == "CONFLICT")
        .order_by(SyncOperation.created_at.desc())
    ).all()
    return [
        {
            "operation_id": str(o.operation_id),
            "device_id": o.device_id,
            "entity_type": o.entity_type,
            "entity_id": o.entity_id,
            "payload": o.payload,
            "conflict_reason": o.conflict_reason,
            "created_at": o.created_at.isoformat(),
        }
        for o in rows
    ]


@router.post("/sync/conflicts/{operation_id}/resolve")
def resolve_sync_conflict(
    operation_id: str,
    payload: ConflictResolveRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        oid = uuid.UUID(operation_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Sync operation not found.") from exc
    op = db.get(SyncOperation, oid)
    if op is None:
        raise HTTPException(status_code=404, detail="Sync operation not found.")
    if op.status != "CONFLICT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sync operation is already resolved.",
        )

    applied_entity: str | None = None
    if payload.resolution == "ACCEPT_OFFLINE":
        data = op.payload or {}
        if op.entity_type == "ATTENDANCE":
            user_code = str(data.get("user_code") or "").strip()
            batch_name = str(data.get("batch_name") or "").strip()
            sess_date = date.fromisoformat(str(data.get("session_date") or date.today().isoformat()))
            rec = db.scalar(
                select(AttendanceRecord).where(
                    AttendanceRecord.user_code == user_code,
                    AttendanceRecord.batch_name == batch_name,
                    AttendanceRecord.session_date == sess_date,
                )
            )
            new_status = str(data.get("status") or "PRESENT")
            if rec is not None:
                rec.status = new_status
                rec.notes = f"Synced conflict override: {payload.note.strip()}"[:240]
            else:
                rec = AttendanceRecord(
                    user_code=user_code,
                    batch_name=batch_name,
                    session_date=sess_date,
                    status=new_status,
                )
                db.add(rec)
            applied_entity = "ATTENDANCE"
        elif op.entity_type == "TIMING_SESSION":
            db.add(
                TimingRecord(
                    user_code=str(data.get("athlete_user_code") or "").strip(),
                    session_label=str(data.get("session_label") or "Offline Session"),
                    distance_m=int(data.get("distance_m") or 300),
                    elapsed_ms=int(data.get("elapsed_ms") or 1000),
                    is_official=False,
                )
            )
            applied_entity = "TIMING_SESSION"
        elif op.entity_type == "RACE_TIMING":
            race_id_str = str(data.get("race_id") or op.entity_id or "").strip()
            event_id_str = str(data.get("event_id") or "").strip()
            athlete_code = str(data.get("athlete_code") or "").strip()
            if not race_id_str or not event_id_str or not athlete_code:
                raise HTTPException(status_code=422, detail="Incomplete RACE_TIMING conflict payload.")
            rid = uuid.UUID(race_id_str)
            eid = uuid.UUID(event_id_str)
            rt = db.scalar(
                select(RaceTiming).where(
                    RaceTiming.race_id == rid, RaceTiming.athlete_code == athlete_code
                )
            )
            actor_acct = db.get(Account, op.account_id)
            actor_code = actor_acct.user_code if actor_acct else auth.account.user_code
            if rt is not None:
                rt.elapsed_ms = int(data.get("elapsed_ms") or rt.elapsed_ms)
                rt.outcome_status = str(data.get("outcome_status") or rt.outcome_status)
                rt.official_user_code = actor_code
                rt.sync_key = op.idempotency_key
            else:
                db.add(
                    RaceTiming(
                        race_id=rid,
                        event_id=eid,
                        athlete_code=athlete_code,
                        official_user_code=actor_code,
                        elapsed_ms=int(data.get("elapsed_ms") or 1000),
                        outcome_status=str(data.get("outcome_status") or "FINISHED"),
                        sync_key=op.idempotency_key,
                    )
                )
            applied_entity = "RACE_TIMING"
        elif op.entity_type == "EVENT_CHECKIN":
            event_id_str = str(data.get("event_id") or op.entity_id or "").strip()
            participant_ref = str(
                data.get("participant_ref") or data.get("athlete_code") or ""
            ).strip()
            participant_type = str(data.get("participant_type") or "ATHLETE").strip().upper()
            if not event_id_str or not participant_ref:
                raise HTTPException(status_code=422, detail="Incomplete EVENT_CHECKIN conflict payload.")
            eid = uuid.UUID(event_id_str)
            ck = db.scalar(
                select(EventCheckin).where(
                    EventCheckin.event_id == eid,
                    EventCheckin.participant_ref == participant_ref,
                    EventCheckin.participant_type == participant_type,
                )
            )
            actor_acct = db.get(Account, op.account_id)
            actor_code = actor_acct.user_code if actor_acct else auth.account.user_code
            if ck is not None:
                ck.equipment_ok = bool(data.get("equipment_ok", ck.equipment_ok))
                ck.status = str(data.get("status") or ck.status)
                ck.checked_by_user_code = actor_code
                ck.sync_key = op.idempotency_key
            else:
                db.add(
                    EventCheckin(
                        event_id=eid,
                        participant_type=participant_type,
                        participant_ref=participant_ref,
                        equipment_ok=bool(data.get("equipment_ok", True)),
                        status=str(data.get("status") or "PRESENT"),
                        sync_key=op.idempotency_key,
                        checked_by_user_code=actor_code,
                    )
                )
            applied_entity = "EVENT_CHECKIN"

    op.status = "ACCEPTED" if payload.resolution == "ACCEPT_OFFLINE" else "REJECTED"
    op.conflict_reason = payload.note.strip()
    op.resolved_by_account_id = auth.account.account_id
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SYNC_CONFLICT_RESOLVED",
        entity_type="SYNC_OPERATION",
        entity_id=str(op.operation_id),
        details={"resolution": payload.resolution, "applied_entity": applied_entity},
    )
    db.commit()
    return {"operation_id": str(op.operation_id), "status": op.status, "applied_entity": applied_entity}


@router.get("/stream/events")
async def stream_realtime_events(
    once: bool = Query(default=False),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Server-Sent Events stream delivering real-time unread notifications & server heartbeat."""

    def _build_snapshot_payload() -> str:
        unread = db.scalars(
            select(Notification)
            .where(
                Notification.account_id == auth.account.account_id,
                Notification.status != "READ",
            )
            .order_by(Notification.created_at.desc())
            .limit(10)
        ).all()
        payload = {
            "user_code": auth.account.user_code,
            "role_code": auth.role_code,
            "unread_count": len(unread),
            "latest": [
                {
                    "notification_id": str(n.notification_id),
                    "channel": n.channel,
                    "title": n.title,
                    "status": n.status,
                    "created_at": n.created_at.isoformat(),
                }
                for n in unread
            ],
            "server_time": utcnow().isoformat(),
        }
        return f"event: snapshot\ndata: {json.dumps(payload)}\n\n"

    async def event_generator():
        yield _build_snapshot_payload()
        if once:
            return
        for _ in range(3):
            await asyncio.sleep(2.0)
            yield f"event: heartbeat\ndata: {json.dumps({'server_time': utcnow().isoformat()})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
