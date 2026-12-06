from typing import Any
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.iam import AuditLog, Permission, Role, Account

DEFAULT_ROLES = [
    ("STUDENT", "Student or verified guardian athlete account"),
    ("COACH", "IRSSPL or event-scoped external coach"),
    ("ADMIN", "Central operations administrator"),
    ("SUPER_ADMIN", "Organization governance administrator"),
]

DEFAULT_PERMISSIONS = [
    ("registration.review", "Verify and approve student/coach onboarding"),
    ("admin.tasks.manage", "Claim and decide central Admin tasks"),
    ("academy.ops", "Manage academies, batches, and routine schedules"),
    ("events.manage", "Manage competitions and external venue QR"),
    ("results.verify", "Verify provisional and final race results"),
    ("finance.routine", "Manage routine invoices, payments, and refunds"),
]

ROLE_PREFIX = {
    "STUDENT": "ST",
    "COACH": "CO",
    "ADMIN": "AD",
    "SUPER_ADMIN": "SA",
}


def ensure_roles_and_permissions(db: Session) -> None:
    existing_roles = {r.role_code for r in db.scalars(select(Role)).all()}
    for code, desc in DEFAULT_ROLES:
        if code not in existing_roles:
            db.add(Role(role_code=code, description=desc))

    existing_perms = {p.permission_code for p in db.scalars(select(Permission)).all()}
    for code, desc in DEFAULT_PERMISSIONS:
        if code not in existing_perms:
            db.add(Permission(permission_code=code, description=desc))

    db.flush()


def generate_user_code(db: Session, role_code: str) -> str:
    prefix = ROLE_PREFIX.get(role_code, "US")
    role = db.scalar(select(Role).where(Role.role_code == role_code))
    count = 0
    if role is not None:
        count = db.scalar(
            select(func.count(Account.account_id)).where(Account.role_id == role.role_id)
        ) or 0
    return f"IRSSPL-{prefix}-{count + 1:06d}"


def record_audit(
    db: Session,
    *,
    actor_account_id: uuid.UUID | None,
    action: str,
    entity_type: str,
    entity_id: str,
    details: dict[str, Any] | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_account_id=actor_account_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )
