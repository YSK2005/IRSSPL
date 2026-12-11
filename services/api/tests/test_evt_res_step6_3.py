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
from app.models.evt_res import Certificate, RankingSnapshot
from app.models.iam import Account, AccountPermission, AccountSession, Permission, Person, Role
from app.models.student_portal import TimingRecord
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


def test_step6_3_events_byoc_official_timing_protests_rankings_and_certs() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_p = Person(full_name="Super Admin", email="sa63@irsspl.test")
            ad_p = Person(full_name="Central Admin", email="ad63@irsspl.test")
            st1_p = Person(full_name="Athlete One", email="st1_63@irsspl.test")
            co1_p = Person(full_name="Official Coach", email="co1_63@irsspl.test")
            co2_p = Person(full_name="Unofficial Coach", email="co2_63@irsspl.test")
            db.add_all([sa_p, ad_p, st1_p, co1_p, co2_p])
            db.flush()

            sa_acc = Account(
                person_id=sa_p.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-630001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            ad_acc = Account(
                person_id=ad_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-630001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st1_acc = Account(
                person_id=st1_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-630001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co1_acc = Account(
                person_id=co1_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-630001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co2_acc = Account(
                person_id=co2_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-630002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_acc, st1_acc, co1_acc, co2_acc])
            db.flush()
            for perm in db.scalars(select(Permission)).all():
                db.add(
                    AccountPermission(
                        account_id=ad_acc.account_id,
                        permission_id=perm.permission_id,
                    )
                )
            db.flush()

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_sa = AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp)
            s_ad = AccountSession(account_id=ad_acc.account_id, mfa_verified=True, expires_at=exp)
            s_st = AccountSession(account_id=st1_acc.account_id, mfa_verified=False, expires_at=exp)
            s_c1 = AccountSession(account_id=co1_acc.account_id, mfa_verified=False, expires_at=exp)
            s_c2 = AccountSession(account_id=co2_acc.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s_sa, s_ad, s_st, s_c1, s_c2])
            db.commit()

            toks = {
                "SA": create_access_token(
                    subject_account_id=str(sa_acc.account_id),
                    user_code=sa_acc.user_code,
                    role_code="SUPER_ADMIN",
                    session_id=str(s_sa.session_id),
                    mfa_verified=True,
                ),
                "AD": create_access_token(
                    subject_account_id=str(ad_acc.account_id),
                    user_code=ad_acc.user_code,
                    role_code="ADMIN",
                    session_id=str(s_ad.session_id),
                    mfa_verified=True,
                ),
                "ST": create_access_token(
                    subject_account_id=str(st1_acc.account_id),
                    user_code=st1_acc.user_code,
                    role_code="STUDENT",
                    session_id=str(s_st.session_id),
                    mfa_verified=False,
                ),
                "C1": create_access_token(
                    subject_account_id=str(co1_acc.account_id),
                    user_code=co1_acc.user_code,
                    role_code="COACH",
                    session_id=str(s_c1.session_id),
                    mfa_verified=False,
                ),
                "C2": create_access_token(
                    subject_account_id=str(co2_acc.account_id),
                    user_code=co2_acc.user_code,
                    role_code="COACH",
                    session_id=str(s_c2.session_id),
                    mfa_verified=False,
                ),
            }

        # 1. Super Admin creates category template; Admin creates MAJOR & ORDINARY competitions
        r_tpl = client.post(
            "/api/v1/category-templates",
            headers={"Authorization": f"Bearer {toks['SA']}"},
            json={
                "template_code": "U14-INLINE-300",
                "name": "U14 Open Inline 300m",
                "age_group": "U14",
                "gender": "OPEN",
                "skate_type": "INLINE",
                "default_distance_m": 300,
                "race_format": "HEAT",
            },
        )
        assert r_tpl.status_code == 201
        tpl_id = r_tpl.json()["template_id"]

        r_maj = client.post(
            "/api/v1/admin/ops/competitions",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "event_code": "MH-STATE-2026",
                "title": "Maharashtra State Championship",
                "venue": "Pune Balewadi Track",
                "event_tier": "MAJOR",
                "starts_at": "2026-12-22T09:00:00Z",
                "ends_at": "2026-12-23T18:00:00Z",
            },
        )
        assert r_maj.status_code == 201
        ev1_id = r_maj.json()["event_id"]

        # Unapproved MAJOR event cannot be published by Admin; Super Admin approves first
        assert (
            client.post(
                f"/api/v1/competitions/{ev1_id}/publish",
                headers={"Authorization": f"Bearer {toks['AD']}"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/competitions/{ev1_id}/approve",
                headers={"Authorization": f"Bearer {toks['SA']}"},
            ).status_code
            == 200
        )
        assert (
            client.post(
                f"/api/v1/competitions/{ev1_id}/publish",
                headers={"Authorization": f"Bearer {toks['AD']}"},
            ).status_code
            == 200
        )

        # Second event for cross-event BYOC check
        ev2_id = client.post(
            "/api/v1/admin/ops/competitions",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "event_code": "MUM-INV-2026",
                "title": "Mumbai Invitational",
                "venue": "Mumbai Track",
                "event_tier": "ORDINARY",
                "starts_at": "2026-12-28T09:00:00Z",
                "ends_at": "2026-12-28T18:00:00Z",
            },
        ).json()["event_id"]

        # 2. Event category + Race scheduling conflict guard
        r_ec = client.post(
            f"/api/v1/competitions/{ev1_id}/categories",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "template_id": tpl_id,
                "category_name": "U14 Inline 300m",
                "distance_m": 300,
                "race_format": "HEAT",
                "capacity": 32,
            },
        )
        assert r_ec.status_code == 201
        ec_id = r_ec.json()["event_category_id"]

        r_race1 = client.post(
            f"/api/v1/competitions/{ev1_id}/races",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "event_category_id": ec_id,
                "stage": "HEAT",
                "heat_number": 1,
                "track_name": "Track-A",
                "scheduled_at": "2026-12-22T10:00:00Z",
                "rest_minutes": 15,
            },
        )
        assert r_race1.status_code == 201
        race_id = r_race1.json()["race_id"]

        # Overlapping race within 15 mins on Track-A rejected
        r_race_conflict = client.post(
            f"/api/v1/competitions/{ev1_id}/races",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "event_category_id": ec_id,
                "stage": "HEAT",
                "heat_number": 2,
                "track_name": "Track-A",
                "scheduled_at": "2026-12-22T10:05:00Z",
                "rest_minutes": 15,
            },
        )
        assert r_race_conflict.status_code == 409
        assert r_race_conflict.json()["detail"]["code"] == "SCHEDULE_CONFLICT"

        # 3. CR-03 Bring-Your-Own-Coach (same-event constraint & confirmation)
        entry_id = client.post(
            f"/api/v1/student/competitions/{ev1_id}/enter",
            headers={"Authorization": f"Bearer {toks['ST']}"},
            json={"category": "U14 Inline 300m"},
        ).json()["entry_id"]

        ec_ev1 = client.post(
            f"/api/v1/competitions/{ev1_id}/coaches",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "coach_code": "IRSSPL-CO-630001",
                "coach_name": "Official Coach",
                "coach_source": "IRSSPL",
                "safeguarding_verified": True,
            },
        ).json()["event_coach_id"]

        ec_ev2 = client.post(
            f"/api/v1/competitions/{ev2_id}/coaches",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "coach_code": "IRSSPL-CO-630001",
                "coach_name": "Official Coach",
                "coach_source": "IRSSPL",
                "safeguarding_verified": True,
            },
        ).json()["event_coach_id"]

        # Cross-event association MUST fail
        r_cross_byoc = client.post(
            f"/api/v1/entries/{entry_id}/coach-associations",
            headers={"Authorization": f"Bearer {toks['ST']}"},
            json={"event_coach_id": ec_ev2},
        )
        assert r_cross_byoc.status_code == 422
        assert r_cross_byoc.json()["detail"]["code"] == "EVENT_MISMATCH"

        r_byoc = client.post(
            f"/api/v1/entries/{entry_id}/coach-associations",
            headers={"Authorization": f"Bearer {toks['ST']}"},
            json={"event_coach_id": ec_ev1},
        )
        assert r_byoc.status_code == 201
        assoc_id = r_byoc.json()["association_id"]

        r_conf_byoc = client.post(
            f"/api/v1/coach-associations/{assoc_id}/confirm",
            headers={"Authorization": f"Bearer {toks['C1']}"},
        )
        assert r_conf_byoc.status_code == 200
        assert r_conf_byoc.json()["confirmation_status"] == "CONFIRMED"

        # 4. Bib allocation, idempotent check-in, and official timing isolated from training
        r_bib = client.post(
            f"/api/v1/entries/{entry_id}/bib",
            headers={"Authorization": f"Bearer {toks['AD']}"},
        )
        assert r_bib.status_code == 201
        assert r_bib.json()["bib_number"].startswith("BIB-")

        r_chk1 = client.post(
            f"/api/v1/events/{ev1_id}/checkins",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "participant_type": "ATHLETE",
                "participant_ref": "IRSSPL-ST-630001",
                "sync_key": "chk-63-1",
            },
        )
        assert r_chk1.status_code == 201
        assert r_chk1.json()["deduplicated"] is False
        r_chk2 = client.post(
            f"/api/v1/events/{ev1_id}/checkins",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "participant_type": "ATHLETE",
                "participant_ref": "IRSSPL-ST-630001",
                "sync_key": "chk-63-1",
            },
        )
        assert r_chk2.json()["deduplicated"] is True

        # Unappointed coach denied from official race timing
        assert (
            client.post(
                f"/api/v1/races/{race_id}/timings",
                headers={"Authorization": f"Bearer {toks['C2']}"},
                json={"athlete_code": "IRSSPL-ST-630001", "elapsed_ms": 27100},
            ).status_code
            == 403
        )

        # Appoint C1 as TIMING_OPERATOR and record official timing
        assert (
            client.post(
                f"/api/v1/competitions/{ev1_id}/officials",
                headers={"Authorization": f"Bearer {toks['AD']}"},
                json={"user_code": "IRSSPL-CO-630001", "duty": "TIMING_OPERATOR"},
            ).status_code
            == 201
        )
        r_ot = client.post(
            f"/api/v1/races/{race_id}/timings",
            headers={"Authorization": f"Bearer {toks['C1']}"},
            json={"athlete_code": "IRSSPL-ST-630001", "elapsed_ms": 27100, "sync_key": "rt-63-1"},
        )
        assert r_ot.status_code == 201

        with SessionLocal() as db:
            # Official race timing never writes into training TimingRecord
            assert db.scalars(select(TimingRecord)).all() == []

        # 5. Provisional result hidden from public -> Verified final result -> Ranking & Certificate -> Correction revokes & reissues
        r_prop = client.post(
            f"/api/v1/races/{race_id}/results/propose",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "athlete_code": "IRSSPL-ST-630001",
                "athlete_name": "Athlete One",
                "category": "U14 Inline 300m",
                "position": 1,
                "official_time_ms": 27100,
                "points": 25,
            },
        )
        assert r_prop.status_code == 201
        assert r_prop.json()["qualification_confirmed"] is False
        res_id = r_prop.json()["result_id"]

        # Public hides PROVISIONAL results
        assert client.get(f"/api/v1/public/results?event_id={ev1_id}").json() == []

        r_ver = client.post(
            f"/api/v1/results/{res_id}/verify",
            headers={"Authorization": f"Bearer {toks['AD']}"},
        )
        assert r_ver.status_code == 200
        assert r_ver.json()["medal"] == "GOLD"
        cert1_code = r_ver.json()["certificate_code"]

        assert len(client.get(f"/api/v1/public/results?event_id={ev1_id}").json()) == 1
        assert client.get(f"/api/v1/public/certificates/{cert1_code}").json()["valid"] is True

        # Protest submitted & reviewed
        r_prot = client.post(
            "/api/v1/protests",
            headers={"Authorization": f"Bearer {toks['ST']}"},
            json={"result_id": res_id, "reason": "Verify lane penalty check"},
        )
        assert r_prot.status_code == 201
        prot_id = r_prot.json()["protest_id"]
        assert (
            client.post(
                f"/api/v1/protests/{prot_id}/decision",
                headers={"Authorization": f"Bearer {toks['AD']}"},
                json={"status": "ACCEPTED", "resolution_note": "Confirmed time adjustment"},
            ).status_code
            == 200
        )

        # Result correction revokes old certificate, reissues new one, and rebuilds rankings
        r_corr = client.post(
            f"/api/v1/results/{res_id}/corrections",
            headers={"Authorization": f"Bearer {toks['SA']}"},
            json={
                "position": 2,
                "official_time_ms": 27350,
                "points": 18,
                "penalty_code": "LANE_WARN",
                "reason": "Updated per accepted protest review",
            },
        )
        assert r_corr.status_code == 200
        assert r_corr.json()["medal"] == "SILVER"
        cert2_code = r_corr.json()["certificate_code"]

        assert client.get(f"/api/v1/public/certificates/{cert1_code}").json()["valid"] is False
        assert client.get(f"/api/v1/public/certificates/{cert2_code}").json()["valid"] is True

        with SessionLocal() as db:
            snaps = db.scalars(
                select(RankingSnapshot).where(
                    RankingSnapshot.event_id == uuid_from(ev1_id),
                    RankingSnapshot.scope_type == "INDIVIDUAL",
                )
            ).all()
            assert len(snaps) == 1
            assert snaps[0].points == 18
            assert snaps[0].silver == 1
            assert len(db.scalars(select(Certificate)).all()) == 2
    finally:
        app.dependency_overrides.clear()


def uuid_from(val: str):
    import uuid
    return uuid.UUID(val)
