r"""
Synthetic development seed script for local IRSSPL testing.
NEVER run against production databases (aborts if ENVIRONMENT=production).

Usage:
    cd services/api
    .\.venv\Scripts\python.exe ..\..\scripts\seed_dev.py
r"""
from __future__ import annotations

import os
import secrets
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API_DIR = ROOT / "services" / "api"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from sqlalchemy import select, update  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.security import generate_totp_secret, hash_password, utcnow  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402, F401
    admin_ops,
    bil_fin_spn,
    coach_portal,
    com_prv_off,
    evt_res,
    iam,
    ops_extra,
    org_mem,
    registration,
    safe_lea,
    student_portal,
    superadmin,
)
from app.models.admin_ops import Batch, Competition, Invoice  # noqa: E402
from app.models.com_prv_off import PolicyVersion  # noqa: E402
from app.models.evt_res import CategoryTemplate  # noqa: E402
from app.models.iam import (  # noqa: E402
    Account,
    AccountPermission,
    AccountSession,
    AdminGroupAssignment,
    AdminResponsibilityGroup,
    Permission,
    Person,
    Role,
)
from app.models.org_mem import AthleteAcademyProfile  # noqa: E402
from app.models.registration import GuardianLink  # noqa: E402
from app.models.safe_lea import Season  # noqa: E402
from app.models.student_portal import Membership  # noqa: E402
from app.models.superadmin import Academy, FeePlan, RulebookVersion  # noqa: E402
from app.services.iam_service import ensure_roles_and_permissions  # noqa: E402
from app.services.org_mem_service import activate_membership  # noqa: E402


def _dev_password(env_var: str) -> str:
    val = os.getenv(env_var, "").strip()
    if val:
        return val
    return f"Dev-{secrets.token_urlsafe(9)}!1"


def main() -> None:
    settings = get_settings()
    env_name = (os.getenv("APP_ENV") or os.getenv("ENVIRONMENT") or settings.environment or "").lower()
    if env_name in {"production", "prod"}:
        raise SystemExit("Refusing to seed production environment.")

    Base.metadata.create_all(bind=engine)

    enable_dev_mfa = os.getenv("DEV_ENABLE_MFA", "0").strip() in {"1", "true", "TRUE"}
    rotate_passwords = os.getenv("DEV_ROTATE_PASSWORDS", "1").strip() in {"1", "true", "TRUE"}

    passwords = {
        "SA": _dev_password("DEV_SUPERADMIN_PASSWORD"),
        "AD1": _dev_password("DEV_ADMIN1_PASSWORD"),
        "AD2": _dev_password("DEV_ADMIN2_PASSWORD"),
        "AD3": _dev_password("DEV_ADMIN3_PASSWORD"),
        "AD4": _dev_password("DEV_ADMIN4_PASSWORD"),
        "CO": _dev_password("DEV_COACH_PASSWORD"),
        "ST": _dev_password("DEV_STUDENT_PASSWORD"),
    }

    with SessionLocal() as db:
        ensure_roles_and_permissions(db)
        roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
        perms = {p.permission_code: p for p in db.scalars(select(Permission)).all()}
        groups = {
            g.group_code: g for g in db.scalars(select(AdminResponsibilityGroup)).all()
        }

        def ensure_user(
            user_code: str,
            full_name: str,
            email: str,
            role_code: str,
            password: str,
            mfa: bool = False,
            status_val: str = "ACTIVE",
        ) -> tuple[Account, str | None]:
            existing = db.scalar(select(Account).where(Account.user_code == user_code))
            if existing is not None:
                if rotate_passwords:
                    existing.password_hash = hash_password(password)
                existing.status = status_val
                if mfa and not existing.mfa_enabled:
                    existing.mfa_enabled = True
                    existing.mfa_secret = existing.mfa_secret or generate_totp_secret()
                elif not mfa and (existing.mfa_enabled or existing.mfa_secret is not None):
                    existing.mfa_enabled = False
                    existing.mfa_secret = None
                return existing, existing.mfa_secret
            person = db.scalar(select(Person).where(Person.email == email))
            if person is None:
                person = Person(full_name=full_name, email=email, mobile="9800000001", mobile_verified=True)
                db.add(person)
                db.flush()
            secret = generate_totp_secret() if mfa else None
            acc = Account(
                person_id=person.person_id,
                role_id=roles[role_code].role_id,
                user_code=user_code,
                google_subject=f"dev-google-{email.strip().lower()}",
                password_hash=hash_password(password),
                mfa_enabled=mfa,
                mfa_secret=secret,
                status=status_val,
            )
            db.add(acc)
            db.flush()
            return acc, secret

        sa, _ = ensure_user("IRSSPL-SA-000001", "IRSSPL Super Admin", "superadmin@irsspl.in", "SUPER_ADMIN", passwords["SA"], mfa=enable_dev_mfa)
        # Legacy unrestricted Central Admin preserved for historical audit integrity, disabled by default
        ad, _ = ensure_user("IRSSPL-AD-000001", "Central Admin Pune (Legacy Disabled)", "admin@irsspl.in", "ADMIN", _dev_password("DEV_LEGACY_ADMIN_PASSWORD"), mfa=enable_dev_mfa, status_val="INACTIVE")
        ad1, _ = ensure_user("IRSSPL-AD-000002", "Admin 1 - Academy & Membership", "admin1@irsspl.in", "ADMIN", passwords["AD1"], mfa=enable_dev_mfa)
        ad2, _ = ensure_user("IRSSPL-AD-000003", "Admin 2 - Competition & League", "admin2@irsspl.in", "ADMIN", passwords["AD2"], mfa=enable_dev_mfa)
        ad3, _ = ensure_user("IRSSPL-AD-000004", "Admin 3 - Finance & Accounting", "admin3@irsspl.in", "ADMIN", passwords["AD3"], mfa=enable_dev_mfa)
        ad4, _ = ensure_user("IRSSPL-AD-000005", "Admin 4 - Business, Support & Compliance", "admin4@irsspl.in", "ADMIN", passwords["AD4"], mfa=enable_dev_mfa)
        co, _ = ensure_user("IRSSPL-CO-000001", "Coach Vikram Rao", "coach@irsspl.in", "COACH", passwords["CO"])
        st1, _ = ensure_user("IRSSPL-ST-000001", "Aarav Deshmukh", "student@irsspl.in", "STUDENT", passwords["ST"])
        st2, _ = ensure_user("IRSSPL-ST-000002", "Ananya Deshmukh", "ward@irsspl.in", "STUDENT", passwords["ST"])
        parent_acc, _ = ensure_user("IRSSPL-ST-000003", "Priya Deshmukh (Parent)", "parent@irsspl.in", "STUDENT", passwords["ST"])

        now = utcnow()
        # Revoke all unrestricted permissions & active sessions on legacy IRSSPL-AD-000001
        db.execute(
            update(AccountPermission)
            .where(AccountPermission.account_id == ad.account_id, AccountPermission.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.execute(
            update(AccountSession)
            .where(AccountSession.account_id == ad.account_id, AccountSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )

        # Assign each of the 4 Admins to their responsibility group and sync granular permissions
        group_bindings = [
            (ad1, "ADMIN_1_ACADEMY_MEMBERSHIP"),
            (ad2, "ADMIN_2_COMPETITION_LEAGUE"),
            (ad3, "ADMIN_3_FINANCE_ACCOUNTING"),
            (ad4, "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE"),
        ]
        for admin_acc, group_code in group_bindings:
            grp = groups[group_code]
            existing_assign = db.scalar(
                select(AdminGroupAssignment).where(
                    AdminGroupAssignment.account_id == admin_acc.account_id,
                    AdminGroupAssignment.group_id == grp.group_id,
                )
            )
            if existing_assign is None:
                db.add(
                    AdminGroupAssignment(
                        account_id=admin_acc.account_id,
                        group_id=grp.group_id,
                        assigned_by=sa.account_id,
                        is_active=True,
                    )
                )
            else:
                existing_assign.is_active = True

            desired_perms = set(grp.default_permissions or [])
            db.execute(
                update(AccountPermission)
                .where(
                    AccountPermission.account_id == admin_acc.account_id,
                    AccountPermission.revoked_at.is_(None),
                )
                .values(revoked_at=now)
            )
            for pcode in sorted(desired_perms):
                p = perms.get(pcode)
                if p is None:
                    continue
                existing_grant = db.scalar(
                    select(AccountPermission).where(
                        AccountPermission.account_id == admin_acc.account_id,
                        AccountPermission.permission_id == p.permission_id,
                    )
                )
                if existing_grant is not None:
                    existing_grant.revoked_at = None
                    existing_grant.granted_by = sa.account_id
                    existing_grant.scope = {"groups": [group_code]}
                else:
                    db.add(
                        AccountPermission(
                            account_id=admin_acc.account_id,
                            permission_id=p.permission_id,
                            granted_by=sa.account_id,
                            scope={"groups": [group_code]},
                        )
                    )

        if db.scalar(select(GuardianLink).where(GuardianLink.athlete_person_id == st2.person_id)) is None:
            db.add(
                GuardianLink(
                    guardian_account_id=parent_acc.account_id,
                    guardian_email="parent@irsspl.in",
                    guardian_name="Priya Deshmukh (Parent)",
                    athlete_person_id=st2.person_id,
                    relationship="Mother",
                    verification_status="VERIFIED",
                )
            )

        acad1 = db.scalar(select(Academy).where(Academy.code == "ACAD-PUN-01"))
        if acad1 is None:
            acad1 = Academy(
                code="ACAD-PUN-01",
                name="IRSSPL Pune Balewadi Rink",
                address="Balewadi Sports Complex",
                city="Pune",
                district="Pune",
                state="Maharashtra",
                pin_code="411045",
                capacity=150,
                status="ACTIVE",
                created_by_account_id=sa.account_id,
            )
            db.add(acad1)

        acad2 = db.scalar(select(Academy).where(Academy.code == "ACAD-MUM-01"))
        if acad2 is None:
            acad2 = Academy(
                code="ACAD-MUM-01",
                name="IRSSPL Mumbai Bandra Rink",
                address="Bandra Reclamation Track",
                city="Mumbai",
                district="Mumbai",
                state="Maharashtra",
                pin_code="400050",
                capacity=120,
                status="ACTIVE",
                created_by_account_id=sa.account_id,
            )
            db.add(acad2)
        db.flush()

        if db.scalar(select(AthleteAcademyProfile).where(AthleteAcademyProfile.user_code == st1.user_code)) is None:
            db.add(AthleteAcademyProfile(person_id=st1.person_id, user_code=st1.user_code, primary_academy_id=acad1.academy_id, skate_type="INLINE", skill_level="Competitive"))

        if db.scalar(select(Batch).where(Batch.name == "Pune Morning Sprint")) is None:
            db.add(Batch(academy_id=acad1.academy_id, name="Pune Morning Sprint", category="Inline Junior", schedule_summary="Mon/Wed/Fri 06:30-08:00", capacity=25, coach_user_code=co.user_code, status="ACTIVE", created_by_account_id=ad.account_id))

        for code, title, applies_to, amt in [
            ("STU-ANNUAL-2026", "Annual Student Membership (Reg Included)", "STUDENT_MEMBERSHIP", 250000),
            ("COACH-ANNUAL-2026", "Annual IRSSPL Coach Membership", "COACH_MEMBERSHIP", 350000),
        ]:
            if db.scalar(select(FeePlan).where(FeePlan.plan_code == code)) is None:
                db.add(FeePlan(plan_code=code, title=title, applies_to=applies_to, amount_minor=amt, currency="INR", billing_cycle="ANNUAL", is_active=True, created_by_account_id=sa.account_id))

        if db.scalar(select(RulebookVersion).where(RulebookVersion.version_code == "RB-2026-V1")) is None:
            db.add(RulebookVersion(version_code="RB-2026-V1", title="IRSSPL Speed Skating Rules 2026", discipline="SPEED_TRACK", scoring_rules={"1": 25, "2": 18, "3": 15}, status="PUBLISHED", created_by_account_id=sa.account_id))

        if db.scalar(select(CategoryTemplate).where(CategoryTemplate.template_code == "U14-INLINE-300")) is None:
            db.add(CategoryTemplate(template_code="U14-INLINE-300", name="U14 Open Inline 300m", age_group="U14", gender="OPEN", skate_type="INLINE", default_distance_m=300, race_format="HEAT", created_by_account_id=sa.account_id))

        if db.scalar(select(Season).where(Season.season_code == "MH-2026")) is None:
            db.add(Season(season_code="MH-2026", name="Maharashtra Premier Season 2026", start_date=date(2026, 10, 1), end_date=date(2027, 3, 31), status="ACTIVE", created_by_account_id=ad.account_id))

        if db.scalar(select(Competition).where(Competition.event_code == "IRSSPL-MH-OPEN-26")) is None:
            db.add(Competition(event_code="IRSSPL-MH-OPEN-26", title="Maharashtra Open Speed Championship", venue="Pune Balewadi Track", event_tier="ORDINARY", starts_at=datetime.now(timezone.utc) + timedelta(days=14), ends_at=datetime.now(timezone.utc) + timedelta(days=15), rule_version_code="RB-2026-V1", status="PUBLISHED", created_by_account_id=ad.account_id))

        if db.scalar(select(Membership).where(Membership.user_code == st1.user_code)) is None:
            inv = Invoice(invoice_number="INV-SEED-0001", person_email="student@irsspl.in", user_code=st1.user_code, description="Annual Student Membership", amount_minor=250000, currency="INR", status="PAID", payment_ref="SEED-UPI-001", paid_at=datetime.now(timezone.utc), created_by_account_id=ad.account_id)
            db.add(inv)
            db.flush()
            mem = Membership(person_id=st1.person_id, user_code=st1.user_code, member_type="STUDENT", academy_name=acad1.name, skate_type="INLINE", status="PENDING_PAYMENT", invoice_id=inv.invoice_id)
            db.add(mem)
            db.flush()
            activate_membership(db, membership=mem, actor_account_id=ad.account_id)

        for p_type, v_code, p_title, p_body in [
            ("PRIVACY", "PRIV-2026-V1", "IRSSPL Privacy & Data Minimization Policy", "IRSSPL stores only required athlete/coach data, masks Aadhaar (last 4 digits + keyed SHA-256), and excludes medical/DOB from public QR scans."),
            ("TERMS", "TERMS-2026-V1", "IRSSPL Participation & Membership Terms", "Annual student and coach memberships govern academy access, league eligibility, and code of conduct across IRSSPL centers."),
            ("SAFEGUARDING", "SAFE-2026-V1", "IRSSPL Child Safeguarding & Welfare Charter", "Minors require verified parent/guardian consent. Private unsupervised coach-minor messaging is restricted; confidential safety escalation is enforced."),
            ("MEDIA_CONSENT", "MEDIA-2026-V1", "Optional Photography & Event Media Consent", "Optional consent for official race photography and podium highlights; can be withdrawn anytime in your portal Consent & Privacy tab."),
        ]:
            if db.scalar(select(PolicyVersion).where(PolicyVersion.policy_type == p_type, PolicyVersion.status == "EFFECTIVE")) is None:
                db.add(PolicyVersion(policy_type=p_type, version_code=v_code, title=p_title, content=p_body, status="EFFECTIVE"))

        db.commit()

        print("=== IRSSPL Dev Seed Complete ===")
        print(f"Super Admin: superadmin@irsspl.in ({sa.user_code}) / {passwords['SA']}")
        print(f"Legacy Central Admin: admin@irsspl.in ({ad.user_code}) -> INACTIVE (permissions revoked)")
        print(f"Admin 1 (Academy & Membership): admin1@irsspl.in ({ad1.user_code}) / {passwords['AD1']}")
        print(f"Admin 2 (Competition & League): admin2@irsspl.in ({ad2.user_code}) / {passwords['AD2']}")
        print(f"Admin 3 (Finance & Accounting): admin3@irsspl.in ({ad3.user_code}) / {passwords['AD3']}")
        print(f"Admin 4 (Business, Support & Compliance): admin4@irsspl.in ({ad4.user_code}) / {passwords['AD4']}")
        print(f"Coach: {co.user_code} / {passwords['CO']}")
        print(f"Student: {st1.user_code} / {passwords['ST']}  (Ward: {st2.user_code})")


if __name__ == "__main__":
    main()
