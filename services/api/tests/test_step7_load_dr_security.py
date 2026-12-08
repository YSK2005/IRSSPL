from __future__ import annotations

import importlib.util
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    AdminTask,
    Permission,
    Person,
    Role,
)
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


def test_step7_security_headers_default_deny_and_load_throughput() -> None:
    client, SessionLocal = _build_test_client()
    try:
        # 1. Security headers verified on health & API endpoints
        r_health = client.get("/api/v1/health")
        assert r_health.status_code == 200
        assert r_health.headers.get("x-content-type-options") == "nosniff"
        assert r_health.headers.get("x-frame-options") == "DENY"
        assert r_health.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

        # 2. Default-deny sweep (unauthenticated)
        for path in [
            "/api/v1/admin/ops/overview",
            "/api/v1/superadmin/admins",
            "/api/v1/coach/overview",
            "/api/v1/student/membership",
            "/api/v1/finance/reconciliation",
            "/api/v1/privacy/requests",
        ]:
            res = client.get(path)
            assert res.status_code in {401, 403}, f"Expected 401/403 for {path}, got {res.status_code}"

        # 3. Create accounts & test cross-role denial + optimistic task contention (T13)
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            p_ad1 = Person(full_name="Admin Load 1", email="ad1.load@irsspl.in", mobile="9911000001")
            p_ad2 = Person(full_name="Admin Load 2", email="ad2.load@irsspl.in", mobile="9911000002")
            p_st = Person(full_name="Student Denial", email="st.denial@irsspl.in", mobile="9911000003")
            db.add_all([p_ad1, p_ad2, p_st])
            db.flush()

            ad1 = Account(
                person_id=p_ad1.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-700001",
                password_hash=hash_password("AdminLoad!2026"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            ad2 = Account(
                person_id=p_ad2.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-700002",
                password_hash=hash_password("AdminLoad!2026"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st = Account(
                person_id=p_st.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-700003",
                password_hash=hash_password("StudentLoad!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([ad1, ad2, st])
            db.flush()

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            perm_tasks = db.scalar(
                select(Permission).where(Permission.permission_code == "admin.tasks.manage")
            )
            assert perm_tasks is not None
            db.add_all(
                [
                    AccountPermission(
                        account_id=ad1.account_id,
                        permission_id=perm_tasks.permission_id,
                        granted_by=ad1.account_id,
                        scope={"all": True},
                    ),
                    AccountPermission(
                        account_id=ad2.account_id,
                        permission_id=perm_tasks.permission_id,
                        granted_by=ad1.account_id,
                        scope={"all": True},
                    ),
                ]
            )
            s_ad1 = AccountSession(account_id=ad1.account_id, mfa_verified=True, expires_at=exp)
            s_ad2 = AccountSession(account_id=ad2.account_id, mfa_verified=True, expires_at=exp)
            s_st = AccountSession(account_id=st.account_id, mfa_verified=False, expires_at=exp)
            task = AdminTask(task_type="LOAD_VERIFY", object_id="OBJ-7001", status="OPEN", version=1)
            db.add_all([s_ad1, s_ad2, s_st, task])
            db.commit()

            t_ad1 = create_access_token(
                subject_account_id=str(ad1.account_id),
                user_code=ad1.user_code,
                role_code="ADMIN",
                session_id=str(s_ad1.session_id),
                mfa_verified=True,
            )
            t_ad2 = create_access_token(
                subject_account_id=str(ad2.account_id),
                user_code=ad2.user_code,
                role_code="ADMIN",
                session_id=str(s_ad2.session_id),
                mfa_verified=True,
            )
            t_st = create_access_token(
                subject_account_id=str(st.account_id),
                user_code=st.user_code,
                role_code="STUDENT",
                session_id=str(s_st.session_id),
                mfa_verified=False,
            )
            task_id = str(task.task_id)

        assert client.get(
            "/api/v1/superadmin/admins",
            headers={"Authorization": f"Bearer {t_st}"},
        ).status_code == 403

        # Atomic task claim: Admin 1 succeeds with version=1; Admin 2 stale claim with version=1 gets 409
        r_claim1 = client.post(
            f"/api/v1/admin/tasks/{task_id}/claim",
            headers={"Authorization": f"Bearer {t_ad1}"},
            json={"expected_version": 1},
        )
        assert r_claim1.status_code == 200
        r_claim2 = client.post(
            f"/api/v1/admin/tasks/{task_id}/claim",
            headers={"Authorization": f"Bearer {t_ad2}"},
            json={"expected_version": 1},
        )
        assert r_claim2.status_code == 409

        # 4. Bulk registration + verification burst benchmark (40 athletes)
        started = time.perf_counter()
        for idx in range(40):
            r_reg = client.post(
                "/api/v1/registrations/student",
                json={
                    "google_email": f"load.skater.{idx}@gmail.com",
                    "google_subject": f"dev-google-load.skater.{idx}@gmail.com",
                    "full_name": f"Load Skater {idx}",
                    "dob": "2005-04-12",
                    "gender": "Male" if idx % 2 == 0 else "Female",
                    "blood_group": "O+",
                    "mobile": f"970000{idx:04d}",
                    "address": f"{idx} Velodrome Track",
                    "pin_code": "411045",
                    "academy_preference": "IRSSPL Pune Balewadi Rink",
                    "skate_type": "INLINE",
                    "skill_level": "Competitive",
                    "emergency_contact_name": "Guardian Load",
                    "emergency_contact_phone": "9700009999",
                    "fitness_declared": True,
                    "aadhaar_number": f"41005500{idx:04d}",
                    "password": f"LoadPass!{idx:04d}",
                    "issue_instant_credentials": True,
                },
            )
            assert r_reg.status_code == 201
            body = r_reg.json()
            assert body["user_code"].startswith("IRSSPL-ST-")
            assert body["digital_card"]["card_number"].startswith("IRSSPL-CARD-")
        elapsed = time.perf_counter() - started
        assert elapsed < 15.0, f"Bulk registration load took too long: {elapsed:.2f}s"
    finally:
        app.dependency_overrides.clear()


def test_step7_disaster_recovery_backup_and_restore_drill() -> None:
    root_dir = Path(__file__).resolve().parents[3]
    drill_path = root_dir / "scripts" / "backup_restore_drill.py"
    spec = importlib.util.spec_from_file_location("backup_restore_drill", drill_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["backup_restore_drill"] = module
    spec.loader.exec_module(module)

    summary = module.run_sqlite_drill()
    assert summary["rpo_loss_records"] == 0
    assert summary["accounts_restored"] == 1
    assert summary["ledger_balanced_minor"] == 250000
    assert float(summary["rto_ms"]) < 10000.0
