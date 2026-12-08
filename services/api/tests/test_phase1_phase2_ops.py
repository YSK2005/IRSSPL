from __future__ import annotations

import importlib.util
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.rate_limit import rate_limiter
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import Account, AccountSession, Person, Role
from app.models.ops_extra import OutboxEvent
from app.models.superadmin import Academy, RulebookVersion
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


def test_phase1_and_phase2_files_support_public_catalog_rate_limit_and_worker(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("IRSSPL_OBJECT_STORE_DIR", str(tmp_path / "obj_store"))
    rate_limiter.reset()
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            p1 = Person(full_name="Skater One", email="sk1@irsspl.in", mobile="9810000001")
            p2 = Person(full_name="Skater Two", email="sk2@irsspl.in", mobile="9810000002")
            p_ad = Person(full_name="Admin Ops", email="ad.ops@irsspl.in", mobile="9810000003")
            db.add_all([p1, p2, p_ad])
            db.flush()

            st1 = Account(
                person_id=p1.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-610001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            st2 = Account(
                person_id=p2.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-610002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            ad = Account(
                person_id=p_ad.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-610003",
                password_hash=hash_password("Admin!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            db.add_all([st1, st2, ad])
            db.flush()

            db.add(
                Academy(
                    code="ACAD-TEST-01",
                    name="Test Pune Rink",
                    address="Sector 5",
                    city="Pune",
                    district="Pune",
                    state="Maharashtra",
                    pin_code="411045",
                    capacity=80,
                    status="ACTIVE",
                    created_by_account_id=ad.account_id,
                )
            )
            db.add(
                RulebookVersion(
                    version_code="RB-PHASE1",
                    title="IRSSPL Rules Test",
                    discipline="SPEED_TRACK",
                    scoring_rules={"1": 25, "2": 18},
                    status="PUBLISHED",
                    created_by_account_id=ad.account_id,
                )
            )
            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s1 = AccountSession(account_id=st1.account_id, mfa_verified=False, expires_at=exp)
            s2 = AccountSession(account_id=st2.account_id, mfa_verified=False, expires_at=exp)
            sad = AccountSession(account_id=ad.account_id, mfa_verified=True, expires_at=exp)
            db.add_all([s1, s2, sad])
            db.commit()

            t1 = create_access_token(
                subject_account_id=str(st1.account_id),
                user_code=st1.user_code,
                role_code="STUDENT",
                session_id=str(s1.session_id),
                mfa_verified=False,
            )
            t2 = create_access_token(
                subject_account_id=str(st2.account_id),
                user_code=st2.user_code,
                role_code="STUDENT",
                session_id=str(s2.session_id),
                mfa_verified=False,
            )
            tad = create_access_token(
                subject_account_id=str(ad.account_id),
                user_code=ad.user_code,
                role_code="ADMIN",
                session_id=str(sad.session_id),
                mfa_verified=True,
            )

        # 1. Public academies & rulebooks
        r_ac = client.get("/api/v1/public/academies")
        assert r_ac.status_code == 200
        assert any(a["code"] == "ACAD-TEST-01" for a in r_ac.json())

        r_rb = client.get("/api/v1/public/rulebooks")
        assert r_rb.status_code == 200
        assert any(r["version_code"] == "RB-PHASE1" for r in r_rb.json()["rulebooks"])

        # 2. File upload intent + magic-bytes rejection + private access control
        r_intent = client.post(
            "/api/v1/files/upload-intent",
            headers={"Authorization": f"Bearer {t1}"},
            json={
                "filename": "medical-fit.pdf",
                "content_type": "application/pdf",
                "size_bytes": 128,
                "category": "MEDICAL_CERT",
                "visibility": "PRIVATE",
            },
        )
        assert r_intent.status_code == 201
        fid = r_intent.json()["file_id"]

        # Reject fake payload not matching %PDF-
        r_bad_magic = client.put(
            f"/api/v1/files/{fid}/content",
            headers={"Authorization": f"Bearer {t1}"},
            content=b"MZ-EXECUTABLE-NOT-PDF",
        )
        assert r_bad_magic.status_code == 422

        # Upload real PDF bytes
        r_ok_pdf = client.put(
            f"/api/v1/files/{fid}/content",
            headers={"Authorization": f"Bearer {t1}"},
            files={"file": ("medical-fit.pdf", b"%PDF-1.4 sample cert", "application/pdf")},
        )
        assert r_ok_pdf.status_code == 200
        assert r_ok_pdf.json()["status"] == "UPLOADED"

        # Another student is denied downloading private file (403); owner & admin succeed (200)
        assert (
            client.get(
                f"/api/v1/files/{fid}/download",
                headers={"Authorization": f"Bearer {t2}"},
            ).status_code
            == 403
        )
        assert (
            client.get(
                f"/api/v1/files/{fid}/download",
                headers={"Authorization": f"Bearer {t1}"},
            ).status_code
            == 200
        )
        assert (
            client.get(
                f"/api/v1/files/{fid}/download",
                headers={"Authorization": f"Bearer {tad}"},
            ).status_code
            == 200
        )

        # 3. Support tickets (public & authenticated) + Outbox worker processing
        r_pub_ticket = client.post(
            "/api/v1/support/tickets",
            json={
                "requester_name": "Parent Help",
                "requester_email": "parent.help@gmail.com",
                "category": "REGISTRATION",
                "subject": "Need guardian help",
                "description": "Please help link second child profile.",
                "priority": "HIGH",
            },
        )
        assert r_pub_ticket.status_code == 201
        ticket_id = r_pub_ticket.json()["ticket_id"]

        r_resolve = client.post(
            f"/api/v1/support/tickets/{ticket_id}/decision",
            headers={"Authorization": f"Bearer {tad}"},
            json={"status": "RESOLVED", "resolution_note": "Linked child profile via Admin queue."},
        )
        assert r_resolve.status_code == 200
        assert r_resolve.json()["status"] == "RESOLVED"

        # Load Phase 2 worker module & flush outbox events
        root_dir = Path(__file__).resolve().parents[3]
        worker_path = root_dir / "services" / "worker" / "worker.py"
        spec = importlib.util.spec_from_file_location("irsspl_worker", worker_path)
        assert spec is not None and spec.loader is not None
        worker_mod = importlib.util.module_from_spec(spec)
        sys.modules["irsspl_worker"] = worker_mod
        spec.loader.exec_module(worker_mod)

        with SessionLocal() as db:
            summary = worker_mod.process_pending_outbox(db)
            assert summary["checked"] >= 2
            assert summary["sent"] >= 2
            remaining = db.scalars(
                select(OutboxEvent).where(OutboxEvent.status == "PENDING")
            ).all()
            assert len(remaining) == 0

        # 4. HTTP rate limiter rejects 26th auth login attempt per IP with 429 + Retry-After
        rate_limiter.reset()
        saw_429 = False
        for _ in range(30):
            r_rl = client.post(
                "/api/v1/auth/login",
                json={"user_code": "IRSSPL-ST-610001", "password": "Pass!1234"},
            )
            if r_rl.status_code == 429:
                saw_429 = True
                assert r_rl.headers.get("retry-after") is not None
                break
        assert saw_429 is True
    finally:
        rate_limiter.reset()
        app.dependency_overrides.clear()
