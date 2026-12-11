from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pyotp
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Competition
from app.models.evt_res import (
    CategoryTemplate,
    EventCategory,
    Race,
)
from app.models.iam import (
    Account,
    AccountPermission,
    AccountSession,
    Permission,
    Person,
    Role,
)
from app.models.student_portal import EventEntry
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


def test_milestone_b_recovery_sessions_and_external_coach_restricted_mode() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            perms = {p.permission_code: p for p in db.scalars(select(Permission)).all()}

            p_ad = Person(full_name="Ops Admin", email="ad.mb@irsspl.test", mobile="9222220001")
            p_st = Person(full_name="Student Recovery", email="st.mb@gmail.com", mobile="9222220002")
            p_st_other = Person(full_name="Other Athlete", email="other.mb@gmail.com", mobile="9222220003")
            db.add_all([p_ad, p_st, p_st_other])
            db.flush()

            ad_acc = Account(
                person_id=p_ad.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-720001",
                password_hash=hash_password("AdminPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            st_acc = Account(
                person_id=p_st.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-720001",
                google_subject="dev-google-st.mb@gmail.com",
                password_hash=hash_password("OldSkaterPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            st_other = Account(
                person_id=p_st_other.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-720002",
                password_hash=hash_password("OtherPass!2026"),
                mfa_enabled=False,
                status="ACTIVE",
            )
            db.add_all([ad_acc, st_acc, st_other])
            db.flush()

            for code in ("events.manage", "registration.review", "academy.ops"):
                db.add(
                    AccountPermission(
                        account_id=ad_acc.account_id,
                        permission_id=perms[code].permission_id,
                    )
                )

            comp = Competition(
                event_code="EXT-OPEN-26",
                title="External Coach Open",
                venue="Delhi Rink",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=2),
                ends_at=datetime.now(timezone.utc) + timedelta(days=4),
                status="PUBLISHED",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(comp)
            db.flush()
            tpl = CategoryTemplate(
                template_code="EXT-300",
                name="Ext 300m",
                age_group="OPEN",
                gender="OPEN",
                skate_type="INLINE",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(tpl)
            db.flush()
            ec_cat = EventCategory(
                event_id=comp.event_id,
                template_id=tpl.template_id,
                category_name="Open 300m",
                distance_m=300,
            )
            db.add(ec_cat)
            db.flush()
            race = Race(
                event_id=comp.event_id,
                event_category_id=ec_cat.event_category_id,
                stage="FINAL",
                heat_number=1,
                track_name="Track-A",
                scheduled_at=datetime.now(timezone.utc) + timedelta(days=2),
            )
            db.add(race)

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_ad = AccountSession(account_id=ad_acc.account_id, mfa_verified=True, expires_at=exp)
            db.add(s_ad)
            db.commit()

            ad_hdr = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(ad_acc.account_id), user_code=ad_acc.user_code, role_code='ADMIN', session_id=str(s_ad.session_id), mfa_verified=True)}"
            }
            comp_id = str(comp.event_id)
            race_id = str(race.race_id)

        # 1. Google Recovery -> Password Setup -> Login
        r_rec = client.post(
            "/api/v1/auth/recover",
            json={
                "user_code": "IRSSPL-ST-720001",
                "google_subject": "dev-google-st.mb@gmail.com",
                "email": "st.mb@gmail.com",
            },
        )
        assert r_rec.status_code == 200
        rec_token = r_rec.json()["recovery_token"]

        assert (
            client.post(
                "/api/v1/auth/password/setup",
                json={"token": rec_token, "password": "RecoveredPass!2026"},
            ).status_code
            == 200
        )
        r_login1 = client.post(
            "/api/v1/auth/login",
            json={"user_code": "IRSSPL-ST-720001", "password": "RecoveredPass!2026"},
        )
        assert r_login1.status_code == 200
        tok1 = r_login1.json()["access_token"]
        hdr1 = {"Authorization": f"Bearer {tok1}"}

        # 2. Authenticated Password Change + Optional MFA Enroll/Verify/Disable + Session List/Revoke
        assert (
            client.post(
                "/api/v1/auth/change-password",
                headers=hdr1,
                json={"current_password": "RecoveredPass!2026", "new_password": "UpdatedPass!2026"},
            ).status_code
            == 200
        )

        r_login2 = client.post(
            "/api/v1/auth/login",
            json={"user_code": "IRSSPL-ST-720001", "password": "UpdatedPass!2026"},
        )
        assert r_login2.status_code == 200
        hdr2 = {"Authorization": f"Bearer {r_login2.json()['access_token']}"}

        sessions = client.get("/api/v1/auth/sessions", headers=hdr2).json()
        assert len(sessions) == 2
        other_sid = next(s["session_id"] for s in sessions if not s["is_current"])
        assert (
            client.post(f"/api/v1/auth/sessions/{other_sid}/revoke", headers=hdr2).status_code
            == 200
        )
        # Revoked first session is rejected immediately
        assert client.get("/api/v1/me", headers=hdr1).status_code == 401

        enroll = client.post("/api/v1/auth/mfa/enroll", headers=hdr2)
        assert enroll.status_code == 200
        secret = enroll.json()["secret"]
        verify = client.post(
            "/api/v1/auth/mfa/verify",
            headers=hdr2,
            json={"code": pyotp.TOTP(secret).now()},
        )
        assert verify.status_code == 200
        hdr2_mfa = {"Authorization": f"Bearer {verify.json()['access_token']}"}
        assert (
            client.post(
                "/api/v1/auth/mfa/disable",
                headers=hdr2_mfa,
                json={"password": "UpdatedPass!2026"},
            ).status_code
            == 200
        )

        # 3. External Coach Restricted Mode (PRD 7.17)
        qr_res = client.post(
            "/api/v1/public/venue-qr",
            headers=ad_hdr,
            json={
                "event_code": "EXT-OPEN-26",
                "event_title": "External Coach Open",
                "participant_type": "EXTERNAL_COACH",
                "ttl_hours": 12,
            },
        )
        assert qr_res.status_code == 201
        qr_token = qr_res.json()["qr_token"]

        ext_reg = client.post(
            f"/api/v1/public/spot-register/{qr_token}",
            json={
                "full_name": "Coach Guest Singh",
                "dob": "1986-04-12",
                "gender": "Male",
                "mobile": "9888880001",
                "email": "ext.coach@example.com",
                "skate_type": "INLINE",
                "club_or_academy": "Independent Club",
                "accompanying_athlete_ref": "IRSSPL-ST-720001",
            },
        )
        assert ext_reg.status_code == 201
        assert ext_reg.json()["grants_annual_membership"] is False
        ext_code = ext_reg.json()["accreditation_code"]

        # Cannot log in before Admin verifies external coach for the competition
        assert (
            client.post(
                "/api/v1/auth/external-coach/login",
                json={"accreditation_code": ext_code, "email": "ext.coach@example.com"},
            ).status_code
            == 403
        )

        # Admin registers & verifies EventCoach, plus links associated athlete entry
        ec_reg = client.post(
            f"/api/v1/competitions/{comp_id}/coaches",
            headers=ad_hdr,
            json={
                "coach_code": ext_code,
                "coach_name": "Coach Guest Singh",
                "coach_source": "EXTERNAL",
                "safeguarding_verified": True,
            },
        )
        assert ec_reg.status_code == 201
        with SessionLocal() as db:
            db.add(
                EventEntry(
                    event_id=__import__("uuid").UUID(comp_id),
                    event_code="EXT-OPEN-26",
                    athlete_user_code="IRSSPL-ST-720001",
                    category="Open 300m",
                    coach_user_code=ext_code,
                    byoc_status="PENDING_COACH",
                    status="ENTERED",
                )
            )
            db.commit()

        ext_login = client.post(
            "/api/v1/auth/external-coach/login",
            json={"accreditation_code": ext_code, "email": "ext.coach@example.com"},
        )
        assert ext_login.status_code == 200
        assert ext_login.json()["status"] == "EXTERNAL_EVENT"
        ext_hdr = {"Authorization": f"Bearer {ext_login.json()['access_token']}"}

        me_ext = client.get("/api/v1/me", headers=ext_hdr).json()
        assert me_ext["restricted_mode"] is True

        ov_ext = client.get("/api/v1/coach/overview", headers=ext_hdr).json()
        assert ov_ext["restricted_mode"] is True
        assert ov_ext["pending_byoc"] == 1

        # Allowed: confirm own BYOC request & check in associated athlete
        byoc_rows = client.get("/api/v1/coach/byoc-requests", headers=ext_hdr).json()
        assert len(byoc_rows) == 1
        assert (
            client.post(
                f"/api/v1/coach/byoc-requests/{byoc_rows[0]['entry_id']}/respond",
                headers=ext_hdr,
                json={"decision": "COACH_CONFIRMED"},
            ).status_code
            == 200
        )
        assert (
            client.post(
                f"/api/v1/events/{comp_id}/checkins",
                headers=ext_hdr,
                json={"participant_type": "ATHLETE", "participant_ref": "IRSSPL-ST-720001"},
            ).status_code
            == 201
        )

        # Denied: internal batches/attendance/timings/assessments, official race timing, unrelated athlete check-in
        assert client.get("/api/v1/coach/batches", headers=ext_hdr).status_code == 403
        assert client.get("/api/v1/coach/attendance", headers=ext_hdr).status_code == 403
        assert client.get("/api/v1/coach/timings", headers=ext_hdr).status_code == 403
        assert client.get("/api/v1/coach/assessments", headers=ext_hdr).status_code == 403
        assert (
            client.post(
                f"/api/v1/races/{race_id}/timings",
                headers=ext_hdr,
                json={"athlete_code": "IRSSPL-ST-720001", "elapsed_ms": 29000},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/events/{comp_id}/checkins",
                headers=ext_hdr,
                json={"participant_type": "ATHLETE", "participant_ref": "IRSSPL-ST-720002"},
            ).status_code
            == 403
        )
    finally:
        app.dependency_overrides.clear()
