from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import Account, AccountSession, Person, Role
from app.services.iam_service import ensure_roles_and_permissions


def _build_test_client() -> tuple[TestClient, sessionmaker]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app), TestingSessionLocal


def test_step5_1_superadmin_governance_flow() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_person = Person(
                full_name="Super Admin One",
                email="superadmin@irsspl.test",
                mobile="9000000100",
            )
            admin_person = Person(
                full_name="Regular Admin",
                email="admin.reg@irsspl.test",
                mobile="9000000101",
            )
            db.add_all([sa_person, admin_person])
            db.flush()

            sa_acc = Account(
                person_id=sa_person.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-900001",
                password_hash=hash_password("SuperPass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            admin_acc = Account(
                person_id=admin_person.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-900002",
                password_hash=hash_password("AdminPass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            db.add_all([sa_acc, admin_acc])
            db.flush()

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            sa_sess = AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp)
            ad_sess = AccountSession(
                account_id=admin_acc.account_id, mfa_verified=True, expires_at=exp
            )
            db.add_all([sa_sess, ad_sess])
            db.commit()

            sa_token = create_access_token(
                subject_account_id=str(sa_acc.account_id),
                user_code=sa_acc.user_code,
                role_code="SUPER_ADMIN",
                session_id=str(sa_sess.session_id),
                mfa_verified=True,
            )
            admin_token = create_access_token(
                subject_account_id=str(admin_acc.account_id),
                user_code=admin_acc.user_code,
                role_code="ADMIN",
                session_id=str(ad_sess.session_id),
                mfa_verified=True,
            )

        # 1. Non-Super-Admin is denied
        r_denied = client.get(
            "/api/v1/superadmin/overview",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r_denied.status_code == 403

        sa_headers = {"Authorization": f"Bearer {sa_token}"}

        # 2. Academy creation & status toggle
        r_acad = client.post(
            "/api/v1/superadmin/academies",
            headers=sa_headers,
            json={
                "code": "ACAD-DEL-01",
                "name": "IRSSPL Delhi Central Rink",
                "address": "Sector 10 Sports Complex",
                "city": "New Delhi",
                "district": "New Delhi",
                "state": "Delhi",
                "pin_code": "110075",
                "capacity": 150,
            },
        )
        assert r_acad.status_code == 201
        acad_id = r_acad.json()["academy_id"]

        r_acad_toggle = client.patch(
            f"/api/v1/superadmin/academies/{acad_id}",
            headers=sa_headers,
            json={"status": "INACTIVE"},
        )
        assert r_acad_toggle.status_code == 200
        assert r_acad_toggle.json()["status"] == "INACTIVE"

        # 3. Admin roster
        r_admins = client.get("/api/v1/superadmin/admins", headers=sa_headers)
        assert r_admins.status_code == 200
        assert any(a["user_code"] == "IRSSPL-AD-900002" for a in r_admins.json())

        # 4. Fee plans
        r_fee = client.post(
            "/api/v1/superadmin/fee-plans",
            headers=sa_headers,
            json={
                "plan_code": "MEM-ST-2026",
                "title": "Annual Student Membership 2026",
                "applies_to": "STUDENT_MEMBERSHIP",
                "amount_minor": 250000,
                "currency": "INR",
                "billing_cycle": "ANNUAL",
            },
        )
        assert r_fee.status_code == 201
        fee_id = r_fee.json()["fee_plan_id"]
        r_fee_toggle = client.patch(
            f"/api/v1/superadmin/fee-plans/{fee_id}",
            headers=sa_headers,
            json={"is_active": False},
        )
        assert r_fee_toggle.status_code == 200
        assert r_fee_toggle.json()["is_active"] is False

        # 4b. Academy-specific pricing, additional categories, effective dates & price change
        r_fee_acad = client.post(
            "/api/v1/superadmin/fee-plans",
            headers=sa_headers,
            json={
                "plan_code": "PC-DEL-2026",
                "title": "Delhi Personal Coaching Session",
                "applies_to": "PERSONAL_COACHING",
                "amount_minor": 150000,
                "currency": "INR",
                "billing_cycle": "PER_SESSION",
                "academy_id": acad_id,
                "effective_from": "2026-04-01T00:00:00Z",
                "notes": "Delhi Rink personal coaching tariff",
            },
        )
        assert r_fee_acad.status_code == 201
        assert r_fee_acad.json()["academy_id"] == acad_id

        r_fee_update = client.patch(
            f"/api/v1/superadmin/fee-plans/{fee_id}",
            headers=sa_headers,
            json={
                "is_active": True,
                "amount_minor": 275000,
                "effective_from": "2026-05-01T00:00:00Z",
                "notes": "FY26-27 revision",
            },
        )
        assert r_fee_update.status_code == 200
        assert r_fee_update.json()["amount_minor"] == 275000

        # 4c. Discounts, scholarships, late payment & refund policies
        r_pol_get = client.get("/api/v1/superadmin/pricing-policies", headers=sa_headers)
        assert r_pol_get.status_code == 200
        assert "discounts_scholarships" in r_pol_get.json()

        r_pol_put = client.put(
            "/api/v1/superadmin/pricing-policies",
            headers=sa_headers,
            json={
                "discounts_scholarships": {"sibling_discount_pct": 15, "merit_scholarship_pct": 30},
                "late_payment": {"grace_period_days": 5, "late_fee_type": "FIXED", "late_fee_value": 25000},
                "refund_policy": {"full_refund_before_days": 10, "partial_refund_pct": 60},
            },
        )
        assert r_pol_put.status_code == 200
        assert r_pol_put.json()["discounts_scholarships"]["sibling_discount_pct"] == 15
        assert r_pol_put.json()["late_payment"]["grace_period_days"] == 5
        assert r_pol_put.json()["refund_policy"]["partial_refund_pct"] == 60

        # 5. Versioned rulebooks & publishing supersedes prior published
        r_rb1 = client.post(
            "/api/v1/superadmin/rulebooks",
            headers=sa_headers,
            json={
                "version_code": "RB-2026.1",
                "title": "Speed Track 2026 v1",
                "discipline": "SPEED_TRACK",
                "scoring_rules": {"first_place_points": 10},
            },
        )
        assert r_rb1.status_code == 201
        rb1_id = r_rb1.json()["rule_version_id"]
        assert (
            client.post(f"/api/v1/superadmin/rulebooks/{rb1_id}/publish", headers=sa_headers).status_code
            == 200
        )

        r_rb2 = client.post(
            "/api/v1/superadmin/rulebooks",
            headers=sa_headers,
            json={
                "version_code": "RB-2026.2",
                "title": "Speed Track 2026 v2",
                "discipline": "SPEED_TRACK",
                "scoring_rules": {"first_place_points": 15},
            },
        )
        assert r_rb2.status_code == 201
        rb2_id = r_rb2.json()["rule_version_id"]
        assert (
            client.post(f"/api/v1/superadmin/rulebooks/{rb2_id}/publish", headers=sa_headers).status_code
            == 200
        )

        r_rbs = client.get("/api/v1/superadmin/rulebooks", headers=sa_headers).json()
        by_code = {r["version_code"]: r["status"] for r in r_rbs}
        assert by_code["RB-2026.1"] == "ARCHIVED"
        assert by_code["RB-2026.2"] == "PUBLISHED"

        # 6. Master settings
        r_set = client.put(
            "/api/v1/superadmin/settings/minor_age_threshold",
            headers=sa_headers,
            json={"setting_value": {"years": 18}, "description": "Minor cutoff"},
        )
        assert r_set.status_code == 200
        assert r_set.json()["setting_value"] == {"years": 18}

        # 7. Critical approvals + overview + audit logs
        r_app = client.post(
            "/api/v1/superadmin/approvals",
            headers=sa_headers,
            json={
                "task_type": "REFUND_OVERRIDE",
                "object_id": "INVOICE:INV-2026-001",
            },
        )
        assert r_app.status_code == 201
        task_id = r_app.json()["task_id"]

        r_dec = client.post(
            f"/api/v1/superadmin/approvals/{task_id}/decision",
            headers=sa_headers,
            json={"decision": "APPROVED", "reason": "Verified duplicate charge"},
        )
        assert r_dec.status_code == 200
        assert r_dec.json()["status"] == "APPROVED"

        r_ov = client.get("/api/v1/superadmin/overview", headers=sa_headers)
        assert r_ov.status_code == 200
        ov = r_ov.json()
        assert ov["academies_total"] == 1
        assert ov["published_rulebooks"] == 1
        assert ov["audit_events"] >= 7

        r_audit = client.get("/api/v1/superadmin/audit-logs", headers=sa_headers)
        assert r_audit.status_code == 200
        assert len(r_audit.json()) >= 7
    finally:
        app.dependency_overrides.clear()
