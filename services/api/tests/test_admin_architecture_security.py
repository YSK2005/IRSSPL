from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.deps import get_db
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.main import app
from app.models.iam import Account, AccountSession, Person, Role
from app.services.iam_service import ensure_roles_and_permissions


def test_four_admin_groups_rbac_mfa_task_routing_and_invoice_snapshots():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        with TestingSessionLocal() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestingSessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.query(Role).all()}
            exp = datetime.now(timezone.utc) + timedelta(hours=2)

            def mk_user(code: str, email: str, role_code: str, mfa_enabled: bool, mfa_verified: bool):
                p = Person(full_name=code, email=email, mobile_verified=True)
                db.add(p)
                db.flush()
                acc = Account(
                    person_id=p.person_id,
                    role_id=roles[role_code].role_id,
                    user_code=code,
                    password_hash=hash_password("StrongPass#2026"),
                    mfa_enabled=mfa_enabled,
                    status="ACTIVE",
                )
                db.add(acc)
                db.flush()
                sess = AccountSession(
                    account_id=acc.account_id,
                    mfa_verified=mfa_verified,
                    expires_at=exp,
                )
                db.add(sess)
                db.flush()
                tok = create_access_token(
                    subject_account_id=str(acc.account_id),
                    user_code=acc.user_code,
                    role_code=role_code,
                    session_id=str(sess.session_id),
                    mfa_verified=mfa_verified,
                )
                return acc, tok

            sa_acc, sa_tok = mk_user("IRSSPL-SA-990001", "sa99@irsspl.in", "SUPER_ADMIN", True, True)
            _, sa_unverified_tok = mk_user("IRSSPL-SA-990002", "sa98@irsspl.in", "SUPER_ADMIN", True, False)
            ad1_acc, ad1_tok = mk_user("IRSSPL-AD-990001", "ad1_99@irsspl.in", "ADMIN", True, True)
            ad2_acc, ad2_tok = mk_user("IRSSPL-AD-990002", "ad2_99@irsspl.in", "ADMIN", True, True)
            ad3_acc, ad3_tok = mk_user("IRSSPL-AD-990003", "ad3_99@irsspl.in", "ADMIN", True, True)
            ad4_acc, ad4_tok = mk_user("IRSSPL-AD-990004", "ad4_99@irsspl.in", "ADMIN", True, True)
            db.commit()
            sa_headers = {"Authorization": f"Bearer {sa_tok}"}
            ad1_id = str(ad1_acc.account_id)
            ad2_id = str(ad2_acc.account_id)
            ad3_id = str(ad3_acc.account_id)
            ad4_id = str(ad4_acc.account_id)

        client = TestClient(app)

        # 1. MFA is enforced for Super Admin / Admin when mfa_enabled=True
        r_mfa_block = client.get(
            "/api/v1/superadmin/overview",
            headers={"Authorization": f"Bearer {sa_unverified_tok}"},
        )
        assert r_mfa_block.status_code == 403

        # 2. All 4 responsibility groups exist
        r_groups = client.get("/api/v1/admin/responsibility-groups", headers=sa_headers)
        assert r_groups.status_code == 200
        group_codes = {g["group_code"] for g in r_groups.json()}
        assert {
            "ADMIN_1_ACADEMY_MEMBERSHIP",
            "ADMIN_2_COMPETITION_LEAGUE",
            "ADMIN_3_FINANCE_ACCOUNTING",
            "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE",
        }.issubset(group_codes)

        # 3. Assign groups to Admin 1..4 (also revokes existing sessions)
        for aid, gcode in [
            (ad1_id, "ADMIN_1_ACADEMY_MEMBERSHIP"),
            (ad2_id, "ADMIN_2_COMPETITION_LEAGUE"),
            (ad3_id, "ADMIN_3_FINANCE_ACCOUNTING"),
            (ad4_id, "ADMIN_4_BUSINESS_SUPPORT_COMPLIANCE"),
        ]:
            r_assign = client.put(
                f"/api/v1/admin/accounts/{aid}/groups",
                headers=sa_headers,
                json={"group_codes": [gcode], "apply_default_permissions": True},
            )
            assert r_assign.status_code == 200
            assert r_assign.json()["revoked_sessions"] >= 1

        # Old token for Admin 1 is immediately rejected as 401 SESSION_REVOKED
        assert (
            client.get(
                "/api/v1/admin/tasks",
                headers={"Authorization": f"Bearer {ad1_tok}"},
            ).status_code
            == 401
        )

        # Issue fresh verified sessions for Admin 1..4 after group assignment
        with TestingSessionLocal() as db:
            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            fresh_tokens = {}
            for code in ("IRSSPL-AD-990001", "IRSSPL-AD-990002", "IRSSPL-AD-990003", "IRSSPL-AD-990004"):
                acc = db.query(Account).filter(Account.user_code == code).one()
                sess = AccountSession(account_id=acc.account_id, mfa_verified=True, expires_at=exp)
                db.add(sess)
                db.flush()
                fresh_tokens[code] = {
                    "Authorization": f"Bearer {create_access_token(subject_account_id=str(acc.account_id), user_code=acc.user_code, role_code='ADMIN', session_id=str(sess.session_id), mfa_verified=True)}"
                }
            db.commit()

        ad1_hdr = fresh_tokens["IRSSPL-AD-990001"]
        ad2_hdr = fresh_tokens["IRSSPL-AD-990002"]
        ad3_hdr = fresh_tokens["IRSSPL-AD-990003"]
        ad4_hdr = fresh_tokens["IRSSPL-AD-990004"]

        # 4. Ordinary Admins cannot modify prices, permissions, or create academies
        for hdr in (ad1_hdr, ad2_hdr, ad3_hdr, ad4_hdr):
            assert (
                client.post(
                    "/api/v1/superadmin/fee-plans",
                    headers=hdr,
                    json={
                        "plan_code": "HACK-PRICE",
                        "title": "Unauthorized",
                        "applies_to": "STUDENT_MEMBERSHIP",
                        "amount_minor": 100,
                    },
                ).status_code
                == 403
            )
            assert (
                client.put(
                    f"/api/v1/admin/accounts/{ad1_id}/permissions",
                    headers=hdr,
                    json={"permissions": ["finance.routine"]},
                ).status_code
                == 403
            )

        # 5. Cross-department isolation
        assert client.get("/api/v1/admin/ops/invoices", headers=ad1_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/competitions", headers=ad1_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/invoices", headers=ad2_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/registrations", headers=ad3_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/batches", headers=ad3_hdr).status_code == 403
        assert client.get("/api/v1/admin/ops/invoices", headers=ad4_hdr).status_code == 403

        # 6. Dynamic task routing (PAYMENT_VERIFICATION -> Admin 4, REFUND_REQUEST -> Admin 3)
        r_task = client.post(
            "/api/v1/admin/tasks",
            headers=sa_headers,
            json={"task_type": "PAYMENT_VERIFICATION", "object_id": "PAY-1001"},
        )
        assert r_task.status_code == 201
        ad4_tasks = client.get("/api/v1/admin/tasks", headers=ad4_hdr)
        assert ad4_tasks.status_code == 200
        assert any(t["object_id"] == "PAY-1001" for t in ad4_tasks.json())

        r_ref_task = client.post(
            "/api/v1/admin/tasks",
            headers=sa_headers,
            json={"task_type": "REFUND_REQUEST", "object_id": "REF-1001"},
        )
        assert r_ref_task.status_code == 201
        ad3_tasks = client.get("/api/v1/admin/tasks", headers=ad3_hdr)
        assert ad3_tasks.status_code == 200
        assert any(t["object_id"] == "REF-1001" for t in ad3_tasks.json())

        # 7. Versioned Pricing & Immutable Invoice Snapshot
        r_fp = client.post(
            "/api/v1/superadmin/fee-plans",
            headers=sa_headers,
            json={
                "plan_code": "MEM-SNAP-2026",
                "title": "Snapshot Membership",
                "applies_to": "STUDENT_MEMBERSHIP",
                "amount_minor": 300000,
                "tax_rate_bps": 1800,
                "currency": "INR",
                "billing_cycle": "ANNUAL",
            },
        )
        assert r_fp.status_code == 201
        fp_id = r_fp.json()["fee_plan_id"]

        r_inv = client.post(
            "/api/v1/admin/ops/invoices",
            headers=ad3_hdr,
            json={
                "person_email": "skater@irsspl.in",
                "description": "Annual Membership Invoice",
                "fee_plan_id": fp_id,
            },
        )
        assert r_inv.status_code == 201
        assert r_inv.json()["amount_minor"] == 354000
        assert r_inv.json()["pricing_version"] == 1
        assert r_inv.json()["pricing_snapshot"]["tax_minor"] == 54000

        # Price changes to 400000 (v2) — previously issued invoice MUST stay 354000 (v1)
        r_fp_upd = client.patch(
            f"/api/v1/superadmin/fee-plans/{fp_id}",
            headers=sa_headers,
            json={"amount_minor": 400000, "change_reason": "FY26 mid-year hike"},
        )
        assert r_fp_upd.status_code == 200
        assert r_fp_upd.json()["version"] == 2

        r_vers = client.get(f"/api/v1/superadmin/fee-plans/{fp_id}/versions", headers=sa_headers)
        assert r_vers.status_code == 200
        assert len(r_vers.json()) == 2
        assert r_vers.json()[1]["delta_minor"] == 100000

        r_invs = client.get("/api/v1/admin/ops/invoices", headers=ad3_hdr)
        assert r_invs.status_code == 200
        assert r_invs.json()[0]["amount_minor"] == 354000
    finally:
        app.dependency_overrides.clear()
