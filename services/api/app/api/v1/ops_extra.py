from __future__ import annotations

import hashlib
import os
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, _load_auth_context, get_current_auth, require_roles
from app.core.security import utcnow
from app.db.session import get_db
from app.models.ops_extra import OutboxEvent, StoredFile, SupportTicket
from app.services.iam_service import record_audit

router = APIRouter(tags=["files-and-support"])

_OPTIONAL_BEARER = HTTPBearer(auto_error=False)
_ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
}
_MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB

_DEFAULT_STORE_DIR = Path(__file__).resolve().parents[3] / "_object_store"


def _get_object_store_dir() -> Path:
    configured = os.getenv("IRSSPL_OBJECT_STORE_DIR")
    target = Path(configured) if configured else _DEFAULT_STORE_DIR
    target.mkdir(parents=True, exist_ok=True)
    return target


def _try_optional_auth(
    credentials: HTTPAuthorizationCredentials | None, db: Session
) -> AuthContext | None:
    if credentials is None or not credentials.credentials:
        return None
    try:
        return _load_auth_context(credentials, db)
    except HTTPException:
        return None


def _matches_magic_bytes(content_type: str, data: bytes) -> bool:
    if len(data) == 0:
        return False
    if content_type == "application/pdf":
        return data.startswith(b"%PDF-")
    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


class UploadIntentRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=240)
    content_type: str = Field(min_length=3, max_length=120)
    size_bytes: int = Field(ge=1, le=_MAX_FILE_BYTES)
    category: Literal[
        "PROFILE_PHOTO",
        "MEDICAL_CERT",
        "COACH_CV",
        "PAYMENT_PROOF",
        "REFUND_EVIDENCE",
        "PROTEST_EVIDENCE",
        "SPONSOR_CONTRACT",
        "OTHER",
    ] = "OTHER"
    visibility: Literal["PRIVATE", "STAFF", "PUBLIC"] = "PRIVATE"


class SupportTicketCreateRequest(BaseModel):
    requester_name: str | None = Field(default=None, min_length=2, max_length=160)
    requester_email: str | None = Field(default=None, min_length=5, max_length=255)
    category: Literal[
        "GENERAL",
        "REGISTRATION",
        "MEMBERSHIP",
        "BILLING",
        "TRAINING",
        "COMPETITION",
        "TECHNICAL",
        "PRIVACY",
    ] = "GENERAL"
    subject: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=6, max_length=3000)
    priority: Literal["LOW", "MEDIUM", "HIGH"] = "MEDIUM"


class SupportTicketDecisionRequest(BaseModel):
    status: Literal["IN_PROGRESS", "RESOLVED", "CLOSED"]
    resolution_note: str = Field(min_length=3, max_length=2000)


@router.post("/files/upload-intent", status_code=status.HTTP_201_CREATED)
def create_upload_intent(
    payload: UploadIntentRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(_OPTIONAL_BEARER),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ctype = payload.content_type.strip().lower()
    if ctype not in _ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Unsupported content_type '{payload.content_type}'. "
                "Allowed: application/pdf, image/png, image/jpeg, image/webp."
            ),
        )

    auth = _try_optional_auth(credentials, db)
    clean_name = Path(payload.filename).name.replace("..", "_")
    file_uuid = uuid.uuid4()
    storage_key = f"{payload.category.lower()}/{file_uuid}_{clean_name}"

    rec = StoredFile(
        file_id=file_uuid,
        owner_account_id=auth.account.account_id if auth else None,
        user_code=auth.account.user_code if auth else None,
        category=payload.category,
        original_filename=clean_name,
        content_type=ctype,
        size_bytes=payload.size_bytes,
        storage_key=storage_key,
        visibility=payload.visibility if auth else "PRIVATE",
        status="PENDING_UPLOAD",
    )
    db.add(rec)
    db.commit()

    return {
        "file_id": str(rec.file_id),
        "storage_key": rec.storage_key,
        "upload_url": f"/api/v1/files/{rec.file_id}/content",
        "download_url": f"/api/v1/files/{rec.file_id}/download",
        "status": rec.status,
    }


@router.put("/files/{file_id}/content")
async def upload_file_content(
    file_id: str,
    request: Request,
    file: UploadFile | None = File(default=None),
    credentials: HTTPAuthorizationCredentials | None = Depends(_OPTIONAL_BEARER),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        fid = uuid.UUID(file_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Upload intent not found.") from exc

    rec = db.get(StoredFile, fid)
    if rec is None:
        raise HTTPException(status_code=404, detail="Upload intent not found.")

    auth = _try_optional_auth(credentials, db)
    if rec.owner_account_id is not None:
        if auth is None or (
            auth.account.account_id != rec.owner_account_id
            and auth.role_code not in {"ADMIN", "SUPER_ADMIN"}
        ):
            raise HTTPException(status_code=403, detail="Not permitted to upload to this file intent.")

    raw = await file.read() if file is not None else await request.body()
    if len(raw) == 0 or len(raw) > _MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Uploaded file is empty or exceeds 10 MB limit.",
        )

    if not _matches_magic_bytes(rec.content_type, raw):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"File binary signature does not match declared {rec.content_type}.",
        )

    target_path = _get_object_store_dir() / rec.storage_key
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(raw)

    digest = hashlib.sha256(raw).hexdigest()
    rec.size_bytes = len(raw)
    rec.checksum_sha256 = digest
    rec.status = "UPLOADED"

    record_audit(
        db,
        actor_account_id=auth.account.account_id if auth else None,
        action="FILE_UPLOADED",
        entity_type="STORED_FILE",
        entity_id=str(rec.file_id),
        details={"category": rec.category, "size_bytes": len(raw)},
    )
    db.commit()

    return {
        "file_id": str(rec.file_id),
        "status": rec.status,
        "size_bytes": rec.size_bytes,
        "checksum_sha256": rec.checksum_sha256,
        "download_url": f"/api/v1/files/{rec.file_id}/download",
    }


@router.get("/files/{file_id}/download")
def download_stored_file(
    file_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(_OPTIONAL_BEARER),
    db: Session = Depends(get_db),
) -> Response:
    try:
        fid = uuid.UUID(file_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="File not found.") from exc

    rec = db.get(StoredFile, fid)
    if rec is None or rec.status == "PENDING_UPLOAD":
        raise HTTPException(status_code=404, detail="Uploaded file not found.")

    if rec.visibility != "PUBLIC":
        auth = _try_optional_auth(credentials, db)
        if auth is None:
            raise HTTPException(status_code=401, detail="Authentication required.")
        is_owner = rec.owner_account_id == auth.account.account_id
        is_staff = auth.role_code in {"ADMIN", "SUPER_ADMIN"}
        if not (is_owner or is_staff):
            raise HTTPException(status_code=403, detail="Insufficient permissions for this private file.")

    file_path = _get_object_store_dir() / rec.storage_key
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File object missing from storage.")

    return Response(
        content=file_path.read_bytes(),
        media_type=rec.content_type,
        headers={
            "Content-Disposition": f'attachment; filename="{rec.original_filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/files")
def list_my_files(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(StoredFile).order_by(StoredFile.created_at.desc())
    if auth.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        stmt = stmt.where(StoredFile.owner_account_id == auth.account.account_id)
    rows = db.scalars(stmt).all()
    return [
        {
            "file_id": str(r.file_id),
            "user_code": r.user_code,
            "category": r.category,
            "original_filename": r.original_filename,
            "content_type": r.content_type,
            "size_bytes": r.size_bytes,
            "visibility": r.visibility,
            "status": r.status,
            "download_url": f"/api/v1/files/{r.file_id}/download",
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/support/tickets", status_code=status.HTTP_201_CREATED)
def create_support_ticket(
    payload: SupportTicketCreateRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(_OPTIONAL_BEARER),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    auth = _try_optional_auth(credentials, db)
    if auth is not None:
        req_name = auth.account.person.full_name
        req_email = (auth.account.person.email or f"{auth.account.user_code.lower()}@irsspl.in").lower()
        user_code = auth.account.user_code
        account_id = auth.account.account_id
    else:
        if not payload.requester_name or not payload.requester_email:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Public visitors must provide requester_name and requester_email.",
            )
        req_name = payload.requester_name.strip()
        req_email = payload.requester_email.strip().lower()
        user_code = None
        account_id = None

    ticket = SupportTicket(
        created_by_account_id=account_id,
        user_code=user_code,
        requester_name=req_name,
        requester_email=req_email,
        category=payload.category,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        priority=payload.priority,
        status="OPEN",
    )
    db.add(ticket)
    db.flush()

    db.add(
        OutboxEvent(
            topic="SUPPORT_TICKET_CREATED",
            aggregate_id=str(ticket.ticket_id),
            payload_json={
                "ticket_id": str(ticket.ticket_id),
                "requester_email": req_email,
                "category": ticket.category,
                "subject": ticket.subject,
                "priority": ticket.priority,
            },
            status="PENDING",
        )
    )
    record_audit(
        db,
        actor_account_id=account_id,
        action="SUPPORT_TICKET_CREATED",
        entity_type="SUPPORT_TICKET",
        entity_id=str(ticket.ticket_id),
        details={"category": ticket.category, "priority": ticket.priority},
    )
    db.commit()

    return {
        "ticket_id": str(ticket.ticket_id),
        "user_code": ticket.user_code,
        "requester_name": ticket.requester_name,
        "category": ticket.category,
        "subject": ticket.subject,
        "priority": ticket.priority,
        "status": ticket.status,
        "created_at": ticket.created_at.isoformat(),
    }


@router.get("/support/tickets")
def list_support_tickets(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(SupportTicket).order_by(SupportTicket.created_at.desc())
    if auth.role_code not in {"ADMIN", "SUPER_ADMIN"}:
        stmt = stmt.where(SupportTicket.created_by_account_id == auth.account.account_id)
    rows = db.scalars(stmt).all()
    return [
        {
            "ticket_id": str(t.ticket_id),
            "user_code": t.user_code,
            "requester_name": t.requester_name,
            "requester_email": t.requester_email,
            "category": t.category,
            "subject": t.subject,
            "description": t.description,
            "priority": t.priority,
            "status": t.status,
            "resolution_note": t.resolution_note,
            "created_at": t.created_at.isoformat(),
            "updated_at": t.updated_at.isoformat(),
        }
        for t in rows
    ]


@router.post("/support/tickets/{ticket_id}/decision")
def update_support_ticket(
    ticket_id: str,
    payload: SupportTicketDecisionRequest,
    auth: AuthContext = Depends(require_roles("ADMIN", "SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        tid = uuid.UUID(ticket_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Ticket not found.") from exc

    ticket = db.get(SupportTicket, tid)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found.")

    ticket.status = payload.status
    ticket.resolution_note = payload.resolution_note.strip()
    ticket.resolved_by_account_id = auth.account.account_id
    ticket.updated_at = utcnow()

    db.add(
        OutboxEvent(
            topic="SUPPORT_TICKET_UPDATED",
            aggregate_id=str(ticket.ticket_id),
            payload_json={
                "ticket_id": str(ticket.ticket_id),
                "requester_email": ticket.requester_email,
                "status": ticket.status,
                "resolution_note": ticket.resolution_note,
            },
            status="PENDING",
        )
    )
    record_audit(
        db,
        actor_account_id=auth.account.account_id,
        action="SUPPORT_TICKET_UPDATED",
        entity_type="SUPPORT_TICKET",
        entity_id=str(ticket.ticket_id),
        details={"status": ticket.status},
    )
    db.commit()

    return {
        "ticket_id": str(ticket.ticket_id),
        "status": ticket.status,
        "resolution_note": ticket.resolution_note,
        "updated_at": ticket.updated_at.isoformat(),
    }
