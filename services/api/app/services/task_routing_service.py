from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import utcnow
from app.models.iam import (
    AdminGroupAssignment,
    AdminResponsibilityGroup,
    AdminTask,
    TaskAssignmentHistory,
)
from app.models.superadmin import MasterSetting

DEFAULT_TASK_ROUTING_RULES: dict[str, dict[str, Any]] = {
    "REGISTRATION_REVIEW": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "registration.review",
        "priority": "HIGH",
        "approval_required": True,
    },
    "STUDENT_REGISTRATION": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "registration.review",
        "priority": "HIGH",
        "approval_required": True,
    },
    "COACH_REGISTRATION": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "coach.credentials.review",
        "priority": "HIGH",
        "approval_required": True,
    },
    "ACADEMY_TRANSFER": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "academy.transfer.review",
        "priority": "NORMAL",
        "approval_required": True,
    },
    "ACADEMY_COACH_ASSIGNMENT": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "coach.assignment.manage",
        "priority": "HIGH",
        "approval_required": True,
    },
    "BATCH_ASSIGNMENT": {
        "group_code": "ADMIN_1_ACADEMY_MEMBERSHIP",
        "required_permission": "batch.manage",
        "priority": "NORMAL",
        "approval_required": False,
    },
    "COMPETITION_REGISTRATION": {
        "group_code": "ADMIN_2_COMPETITION_LEAGUE",
        "required_permission": "events.registration.review",
        "priority": "NORMAL",
        "approval_required": True,
    },
    "EXTERNAL_QR_REGISTRATION": {
        "group_code": "ADMIN_2_COMPETITION_LEAGUE",
        "required_permission": "events.external_qr.manage",
        "priority": "HIGH",
        "approval_required": True,
    },
    "RACE_RESULT_VERIFICATION": {
        "group_code": "ADMIN_2_COMPETITION_LEAGUE",
        "required_permission": "results.verify",
        "priority": "HIGH",
        "approval_required": True,
    },
    "COMPETITION_PROTEST": {
        "group_code": "ADMIN_2_COMPETITION_LEAGUE",
        "required_permission": "protests.review",
        "priority": "URGENT",
        "approval_required": True,
    },
    "PAYMENT_VERIFICATION": {
        "group_code": "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "required_permission": "payments.verify",
        "priority": "HIGH",
        "approval_required": True,
    },
    "REFUND_REQUEST": {
        "group_code": "ADMIN_3_FINANCE_ACCOUNTING",
        "required_permission": "refunds.review",
        "priority": "HIGH",
        "approval_required": True,
    },
    "FINANCIAL_DISCREPANCY": {
        "group_code": "ADMIN_3_FINANCE_ACCOUNTING",
        "required_permission": "payments.reconcile",
        "priority": "URGENT",
        "approval_required": True,
    },
    "SPONSORSHIP_ENQUIRY": {
        "group_code": "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "required_permission": "sponsors.proposals.manage",
        "priority": "NORMAL",
        "approval_required": False,
    },
    "SUPPORT_TICKET": {
        "group_code": "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "required_permission": "support.tickets.manage",
        "priority": "NORMAL",
        "approval_required": False,
    },
    "SAFETY_INCIDENT": {
        "group_code": "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "required_permission": "safety.incidents.manage",
        "priority": "URGENT",
        "approval_required": True,
    },
    "PRIVACY_REQUEST": {
        "group_code": "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "required_permission": "privacy.requests.review",
        "priority": "HIGH",
        "approval_required": True,
    },
    "PRICE_MODIFICATION": {
        "group_code": "SUPER_ADMIN",
        "required_permission": "pricing.approve",
        "priority": "HIGH",
        "approval_required": True,
    },
    "CRITICAL_APPROVAL": {
        "group_code": "SUPER_ADMIN",
        "required_permission": "finance.critical.approve",
        "priority": "URGENT",
        "approval_required": True,
    },
}

TASK_ALLOCATION_SETTING_KEY = "task_allocation.overrides"

VALID_TASK_STATUSES = {
    "OPEN",
    "CLAIMED",
    "DECIDED",
    "PENDING",
    "ASSIGNED",
    "IN_PROGRESS",
    "AWAITING_INFORMATION",
    "AWAITING_APPROVAL",
    "COMPLETED",
    "REJECTED",
    "ESCALATED",
    "CANCELLED",
}


def get_task_routing_rules(db: Session) -> dict[str, dict[str, Any]]:
    setting = db.get(MasterSetting, TASK_ALLOCATION_SETTING_KEY)
    overrides = setting.setting_value if setting and isinstance(setting.setting_value, dict) else {}
    merged = {k: dict(v) for k, v in DEFAULT_TASK_ROUTING_RULES.items()}
    for k, v in overrides.items():
        if isinstance(v, dict):
            merged[k.upper()] = {**merged.get(k.upper(), {}), **v}
    return merged


def create_routed_task(
    db: Session,
    *,
    task_type: str,
    object_id: str,
    title: str = "",
    description: str = "",
    priority: str | None = None,
    due_date: datetime | None = None,
    group_code_override: str | None = None,
    assigned_admin_id: uuid.UUID | None = None,
    actor_account_id: uuid.UUID | None = None,
) -> AdminTask:
    rules = get_task_routing_rules(db)
    tkey = task_type.strip().upper()
    rule = rules.get(tkey, {})
    gcode = (group_code_override or rule.get("group_code") or "").strip().upper()
    group = (
        db.scalar(
            select(AdminResponsibilityGroup).where(AdminResponsibilityGroup.group_code == gcode)
        )
        if gcode and gcode != "SUPER_ADMIN"
        else None
    )

    now = utcnow()
    eff_priority = (priority or rule.get("priority") or "NORMAL").upper()
    eff_due = due_date or (now + timedelta(hours=24 if eff_priority in {"HIGH", "URGENT"} else 72))
    init_status = "ASSIGNED" if assigned_admin_id else "PENDING"

    task = AdminTask(
        task_type=tkey,
        object_id=object_id,
        title=title or f"{tkey.replace('_', ' ').title()} ({object_id})",
        description=description,
        responsibility_group_id=group.group_id if group else None,
        required_permission=rule.get("required_permission"),
        priority=eff_priority,
        due_date=eff_due,
        approval_required=bool(rule.get("approval_required", False)),
        assigned_admin_id=assigned_admin_id,
        assigned_by=actor_account_id if assigned_admin_id else None,
        status=init_status,
        activity_history=[
            {
                "at": now.isoformat(),
                "action": "CREATED",
                "actor_account_id": str(actor_account_id) if actor_account_id else None,
                "group_code": gcode or "UNASSIGNED",
            }
        ],
    )
    db.add(task)
    db.flush()

    db.add(
        TaskAssignmentHistory(
            task_id=task.task_id,
            from_admin_id=None,
            to_admin_id=assigned_admin_id,
            actor_account_id=actor_account_id,
            action="ASSIGNED" if assigned_admin_id else "CREATED",
            reason=f"Routed to {gcode or 'DEFAULT'}",
        )
    )
    return task


def get_account_group_ids(db: Session, account_id: uuid.UUID) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(AdminGroupAssignment.group_id).where(
                AdminGroupAssignment.account_id == account_id,
                AdminGroupAssignment.is_active.is_(True),
            )
        ).all()
    )
