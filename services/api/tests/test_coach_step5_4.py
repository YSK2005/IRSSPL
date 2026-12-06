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
from app.models.admin_ops import Batch, Competition
from app.models.iam import Account, AccountSession, Person, Role
from app.models.student_portal import EventEntry
from app.models.superadmin import Academy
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


def test_step5_4_coach_portal_flows() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            coach_person = Person(
                full_name="Coach Lead",
                email="coach.lead@irsspl.test",
                mobile="9000000401",
            )
            student_person = Person(
                full_name="Student Check",
                email="student.c4@irsspl.test",
                mobile="9000000402",
            )
            db.add_all([coach_person, student_person])
            db.flush()

            coach_acc = Account(
                person_id=coach_person.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-930001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            student_acc = Account(
                person_id=student_person.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-930002",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([coach_acc, student_acc])
            db.flush()

            acad = Academy(
                code="ACAD-BLR-01",
                name="IRSSPL Bengaluru",
                address="Indiranagar Rink",
                city="Bengaluru",
                district="Bengaluru",
                state="Karnataka",
                pin_code="560038",
                capacity=100,
                status="ACTIVE",
                created_by_account_id=coach_acc.account_id,
            )
            db.add(acad)
            db.flush()

            batch = Batch(
                academy_id=acad.academy_id,
                name="Morning Sprint",
                category="Speed",
                schedule_summary="Tue/Thu 06:30-08:00",
                capacity=20,
                coach_user_code="IRSSPL-CO-930001",
                status="ACTIVE",
                created_by_account_id=coach_acc.account_id,
            )
            comp = Competition(
                event_code="IRSSPL-BLR-26",
                title="Bengaluru Open",
                venue="BLR Track",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=5),
                ends_at=datetime.now(timezone.utc) + timedelta(days=6),
                status="SCHEDULED",
                created_by_account_id=coach_acc.account_id,
            )
            db.add_all([batch, comp])
            db.flush()

            entry = EventEntry(
                event_id=comp.event_id,
                event_code=comp.event_code,
                athlete_user_code="IRSSPL-ST-930002",
                category="300m Sprint",
                coach_user_code="IRSSPL-CO-930001",
                byoc_status="PENDING_COACH",
                status="ENTERED",
            )
            db.add(entry)

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            co_sess = AccountSession(
                account_id=coach_acc.account_id, mfa_verified=False, expires_at=exp
            )
            st_sess = AccountSession(
                account_id=student_acc.account_id, mfa_verified=False, expires_at=exp
            )
            db.add_all([co_sess, st_sess])
            db.commit()

            entry_id = str(entry.entry_id)
            coach_token = create_access_token(
                subject_account_id=str(coach_acc.account_id),
                user_code=coach_acc.user_code,
                role_code="COACH",
                session_id=str(co_sess.session_id),
                mfa_verified=False,
            )
            student_token = create_access_token(
                subject_account_id=str(student_acc.account_id),
                user_code=student_acc.user_code,
                role_code="STUDENT",
                session_id=str(st_sess.session_id),
                mfa_verified=False,
            )

        # 1. Student denied
        assert (
            client.get(
                "/api/v1/coach/overview",
                headers={"Authorization": f"Bearer {student_token}"},
            ).status_code
            == 403
        )

        headers = {"Authorization": f"Bearer {coach_token}"}

        # 2. Assigned batches
        r_batches = client.get("/api/v1/coach/batches", headers=headers)
        assert r_batches.status_code == 200
        assert len(r_batches.json()) == 1
        assert r_batches.json()[0]["name"] == "Morning Sprint"

        # 3. Attendance & duplicate guard
        r_att = client.post(
            "/api/v1/coach/attendance",
            headers=headers,
            json={
                "user_code": "IRSSPL-ST-930002",
                "batch_name": "Morning Sprint",
                "session_date": "2026-12-07",
                "status": "PRESENT",
            },
        )
        assert r_att.status_code == 201
        r_att_dup = client.post(
            "/api/v1/coach/attendance",
            headers=headers,
            json={
                "user_code": "IRSSPL-ST-930002",
                "batch_name": "Morning Sprint",
                "session_date": "2026-12-07",
                "status": "PRESENT",
            },
        )
        assert r_att_dup.status_code == 409

        # 4. Stopwatch timing + laps (isolated from official)
        r_tm = client.post(
            "/api/v1/coach/timings",
            headers=headers,
            json={
                "athlete_user_code": "IRSSPL-ST-930002",
                "session_label": "300m Interval",
                "distance_m": 300,
                "elapsed_ms": 29120,
                "laps": [
                    {"lap_number": 1, "duration_ms": 14500, "distance_m": 150},
                    {"lap_number": 2, "duration_ms": 14620, "distance_m": 150},
                ],
            },
        )
        assert r_tm.status_code == 201
        assert r_tm.json()["is_official"] is False

        # 5. Performance assessment
        r_asmt = client.post(
            "/api/v1/coach/assessments",
            headers=headers,
            json={
                "athlete_user_code": "IRSSPL-ST-930002",
                "goal": "Tighter apex crossover",
                "feedback": "Strong push-off; keep low torso through Turn 2.",
                "rating": 9,
            },
        )
        assert r_asmt.status_code == 201

        # 6. BYOC confirmation
        r_byoc = client.get("/api/v1/coach/byoc-requests", headers=headers)
        assert r_byoc.status_code == 200
        assert len(r_byoc.json()) == 1

        r_resp = client.post(
            f"/api/v1/coach/byoc-requests/{entry_id}/respond",
            headers=headers,
            json={"decision": "COACH_CONFIRMED"},
        )
        assert r_resp.status_code == 200
        assert r_resp.json()["byoc_status"] == "COACH_CONFIRMED"

        r_ov = client.get("/api/v1/coach/overview", headers=headers)
        assert r_ov.status_code == 200
        assert r_ov.json()["assigned_batches"] == 1
        assert r_ov.json()["pending_byoc"] == 0
        assert r_ov.json()["assessments_count"] == 1
    finally:
        app.dependency_overrides.clear()
