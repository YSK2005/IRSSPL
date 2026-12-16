from typing import Any
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.iam import (
    Account,
    AdminResponsibilityGroup,
    AuditLog,
    Permission,
    Role,
)

DEFAULT_ROLES = [
    ("STUDENT", "Student or verified guardian athlete account"),
    ("COACH", "IRSSPL or event-scoped external coach"),
    ("ADMIN", "Central operations administrator"),
    ("SUPER_ADMIN", "Organization governance administrator"),
]

DEFAULT_PERMISSIONS = [
    # Legacy / core operation permissions (preserved for compatibility)
    ("registration.review", "Verify and approve student/coach onboarding"),
    ("admin.tasks.manage", "Claim and decide central Admin tasks"),
    ("academy.ops", "Manage academies, batches, and routine schedules"),
    ("events.manage", "Manage competitions and external venue QR"),
    ("results.verify", "Verify provisional and final race results"),
    ("finance.routine", "Manage routine invoices, payments, and refunds"),
    # Admin 1 — Academy & Membership
    ("registration.approve", "Approve student and coach registrations"),
    ("registration.reject", "Reject or request corrections on registrations"),
    ("identity.verify", "Verify identity documents"),
    ("guardian.verify", "Verify guardian relationships and consent"),
    ("coach.credentials.review", "Review coach qualifications and safeguarding"),
    ("membership.read", "View membership records and statuses"),
    ("membership.manage", "Manage membership activation, renewals, and restrictions"),
    ("digital_id.manage", "Monitor, reissue, and revoke digital IDs"),
    ("batch.manage", "Create and manage academy batches and capacities"),
    ("coach.assignment.manage", "Assign coaches to batches and personal coaching"),
    ("student.assignment.manage", "Assign students to batches and manage requests"),
    ("academy.transfer.review", "Review primary and cross-academy transfer requests"),
    ("training.monitor", "Monitor training sessions and schedules"),
    ("attendance.review", "Review attendance and leave requests"),
    ("performance.review", "Monitor athlete training performance"),
    ("reports.academy.read", "View academy operational reports"),
    # Admin 2 — Competition & League
    ("events.routine.approve", "Approve routine competition setups"),
    ("events.registration.review", "Review competition participant registrations"),
    ("events.external_qr.manage", "Generate and manage event-only external QR codes"),
    ("events.external_coach.verify", "Verify external event coaches"),
    ("events.byoc.manage", "Manage Bring Your Own Coach associations"),
    ("league.manage", "Manage approved league seasons"),
    ("teams.manage", "Create and manage academy league teams"),
    ("teams.roster.approve", "Approve league team rosters and replacements"),
    ("races.schedule.manage", "Schedule races, heats, lanes, and bibs"),
    ("races.officials.manage", "Assign race officials"),
    ("races.checkin.manage", "Manage competition check-in"),
    ("races.timing.manage", "Record and manage manual race timing"),
    ("results.routine.correct", "Approve routine result corrections"),
    ("results.publish", "Publish approved final competition results"),
    ("protests.review", "Review competition protests"),
    ("qualification.confirm", "Confirm athlete qualifications"),
    ("rankings.manage", "Trigger and manage ranking calculations"),
    ("awards.manage", "Manage medal and award allocations"),
    ("certificates.manage", "Monitor and issue competition certificates"),
    # Admin 3 — Finance & Accounting
    ("finance.read", "View financial summaries and invoices"),
    ("invoices.manage", "Generate and manage invoices and credit/debit notes"),
    ("payments.verify", "Verify cash, UPI, and bank transfer payment proofs"),
    ("payments.reconcile", "Reconcile payments and settlements"),
    ("receipts.manage", "Generate and manage payment receipts"),
    ("discounts.apply", "Apply approved discounts and waivers within limits"),
    ("refunds.review", "Review refund requests and eligibility"),
    ("refunds.routine.approve", "Approve routine refunds within limits"),
    ("refunds.process", "Process authorized refunds"),
    ("expenses.manage", "Record and manage operational expenses"),
    ("compensation.manage", "Manage salaries, coach compensation, and commissions"),
    ("ledger.read", "View financial ledgers"),
    ("ledger.post", "Post authorized financial ledger entries"),
    ("reports.finance.read", "View financial reports"),
    ("reports.finance.export", "Export PDF/Excel financial reports"),
    # Admin 4 — Business, Support & Compliance
    ("sponsors.manage", "Manage sponsor database and contacts"),
    ("sponsors.proposals.manage", "Manage sponsorship enquiries and proposals"),
    ("sponsors.agreements.prepare", "Prepare sponsorship agreements for approval"),
    ("sponsors.deliverables.manage", "Manage sponsor deliverables and renewals"),
    ("advertising.manage", "Manage branding placements and child-safe ad checks"),
    ("announcements.manage", "Publish authorized public announcements"),
    ("reports.operations.read", "View operational reports"),
    ("reports.sponsorship.read", "View sponsor performance reports"),
    ("support.tickets.manage", "Manage and assign support tickets"),
    ("support.enquiries.manage", "Manage customer enquiries and feedback"),
    ("safety.incidents.manage", "Manage injury incidents and medical clearances"),
    ("safeguarding.review", "Review confidential safeguarding complaints"),
    ("privacy.requests.review", "Review personal data access and correction requests"),
    ("consent.review", "Review policy and consent records"),
    ("compliance.monitor", "Monitor data retention and compliance"),
    ("audit.scoped.read", "View scoped operational audit logs"),
    # Common Admin
    ("admin.dashboard.read", "View scoped Admin dashboard"),
    ("admin.tasks.read_assigned", "View assigned Admin tasks"),
    ("admin.tasks.update_assigned", "Update and decide assigned Admin tasks"),
    ("admin.tasks.escalate", "Escalate tasks to Super Admin"),
    ("notifications.read_own", "Read own notifications"),
    ("account.settings.manage_own", "Manage own account security and settings"),
    # Exclusive Super Admin
    ("admins.create", "Create Admin accounts"),
    ("admins.manage", "Manage Admin account statuses and sessions"),
    ("admins.permissions.manage", "Assign and revoke Admin permissions"),
    ("roles.manage", "Manage responsibility groups and roles"),
    ("permissions.manage", "Manage permission registry"),
    ("admin.tasks.assign", "Assign tasks to Admins"),
    ("admin.tasks.reassign", "Reassign tasks across Admins"),
    ("pricing.create", "Create official pricing plans"),
    ("pricing.update", "Update official pricing plans"),
    ("pricing.approve", "Approve pricing versions"),
    ("pricing.publish", "Publish official pricing versions"),
    ("pricing.archive", "Archive pricing versions"),
    ("pricing.schedule", "Schedule future price changes"),
    ("pricing.history.read", "Read pricing version and approval history"),
    ("academy.create", "Create new academies"),
    ("rules.configure", "Configure rulebooks and scoring rules"),
    ("finance.policy.manage", "Configure refund and late-payment policies"),
    ("finance.limits.configure", "Configure Admin financial approval limits"),
    ("finance.critical.approve", "Approve critical financial transactions and refunds"),
    ("results.critical.approve", "Approve critical result corrections"),
    ("sponsors.agreements.approve", "Approve major sponsorship agreements"),
    ("system.configure", "Configure master system settings"),
    ("security.governance", "Manage platform security policies"),
    ("compliance.governance", "Manage platform privacy and compliance governance"),
]

COMMON_ADMIN_PERMISSIONS = [
    "admin.dashboard.read",
    "admin.tasks.read_assigned",
    "admin.tasks.update_assigned",
    "admin.tasks.escalate",
    "notifications.read_own",
    "account.settings.manage_own",
]

DEFAULT_RESPONSIBILITY_GROUPS: list[tuple[str, str, str, list[str]]] = [
    (
        "ADMIN_1_ACADEMY_MEMBERSHIP",
        "Admin 1 — Academy & Membership",
        "Registration verification, membership & digital IDs, academy & batch operations, coach assignments, transfers, and training monitoring.",
        [
            *COMMON_ADMIN_PERMISSIONS,
            "registration.review",
            "registration.approve",
            "registration.reject",
            "identity.verify",
            "guardian.verify",
            "coach.credentials.review",
            "membership.read",
            "membership.manage",
            "digital_id.manage",
            "academy.ops",
            "batch.manage",
            "coach.assignment.manage",
            "student.assignment.manage",
            "academy.transfer.review",
            "training.monitor",
            "attendance.review",
            "performance.review",
            "reports.academy.read",
        ],
    ),
    (
        "ADMIN_2_COMPETITION_LEAGUE",
        "Admin 2 — Competition & League",
        "Routine competitions, external QR registration, BYOC, league teams & rosters, race scheduling, timing, results, protests, rankings & certificates.",
        [
            *COMMON_ADMIN_PERMISSIONS,
            "events.manage",
            "events.routine.approve",
            "events.registration.review",
            "events.external_qr.manage",
            "events.external_coach.verify",
            "events.byoc.manage",
            "league.manage",
            "teams.manage",
            "teams.roster.approve",
            "races.schedule.manage",
            "races.officials.manage",
            "races.checkin.manage",
            "races.timing.manage",
            "results.verify",
            "results.routine.correct",
            "results.publish",
            "protests.review",
            "qualification.confirm",
            "rankings.manage",
            "awards.manage",
            "certificates.manage",
        ],
    ),
    (
        "ADMIN_3_FINANCE_ACCOUNTING",
        "Admin 3 — Finance & Accounting",
        "Billing & invoices, payment verification & reconciliation, routine refunds within limits, expenses, coach compensation, ledgers & financial reports.",
        [
            *COMMON_ADMIN_PERMISSIONS,
            "finance.read",
            "finance.routine",
            "invoices.manage",
            "payments.verify",
            "payments.reconcile",
            "receipts.manage",
            "discounts.apply",
            "refunds.review",
            "refunds.routine.approve",
            "refunds.process",
            "expenses.manage",
            "compensation.manage",
            "ledger.read",
            "ledger.post",
            "reports.finance.read",
            "reports.finance.export",
        ],
    ),
    (
        "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        "Admin 4 — Business, Support & Compliance",
        "Membership payment verification, sponsorships, advertising & branding, announcements, support tickets, safety & safeguarding, privacy requests & compliance monitoring.",
        [
            *COMMON_ADMIN_PERMISSIONS,
            "payments.verify",
            "sponsors.manage",
            "sponsors.proposals.manage",
            "sponsors.agreements.prepare",
            "sponsors.deliverables.manage",
            "advertising.manage",
            "announcements.manage",
            "reports.operations.read",
            "reports.sponsorship.read",
            "support.tickets.manage",
            "support.enquiries.manage",
            "safety.incidents.manage",
            "safeguarding.review",
            "privacy.requests.review",
            "consent.review",
            "compliance.monitor",
            "audit.scoped.read",
        ],
    ),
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

    existing_groups = {
        g.group_code: g for g in db.scalars(select(AdminResponsibilityGroup)).all()
    }
    for gcode, gname, gdesc, gperms in DEFAULT_RESPONSIBILITY_GROUPS:
        if gcode not in existing_groups:
            db.add(
                AdminResponsibilityGroup(
                    group_code=gcode,
                    name=gname,
                    description=gdesc,
                    default_permissions=gperms,
                    is_active=True,
                )
            )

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
