from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.admin_ops import Batch, Competition
from app.models.iam import Account, AccountPermission, AccountSession, Permission, Person, Role
from app.models.org_mem import BatchEnrollment
from app.models.safe_lea import MedicalProfile
from app.models.student_portal import Membership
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


def test_step6_2_safety_medical_safeguarding_and_league_rosters() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_p = Person(full_name="Super Admin", email="sa62@irsspl.test")
            ad_p = Person(full_name="Central Admin", email="ad62@irsspl.test")
            st1_p = Person(full_name="Skater One", email="st1_62@irsspl.test")
            st2_p = Person(full_name="Reserve Skater", email="st2_62@irsspl.test")
            co_ass_p = Person(full_name="Assigned Coach", email="co1_62@irsspl.test")
            co_unrel_p = Person(full_name="Unrelated Coach", email="co2_62@irsspl.test")
            db.add_all([sa_p, ad_p, st1_p, st2_p, co_ass_p, co_unrel_p])
            db.flush()

            sa_acc = Account(
                person_id=sa_p.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-620001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            ad_acc = Account(
                person_id=ad_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-620001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st1_acc = Account(
                person_id=st1_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-620001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            st2_acc = Account(
                person_id=st2_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-620002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co_ass_acc = Account(
                person_id=co_ass_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-620001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co_unrel_acc = Account(
                person_id=co_unrel_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-620002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_acc, st1_acc, st2_acc, co_ass_acc, co_unrel_acc])
            db.flush()

            acad = Academy(
                code="ACAD-THN-01",
                name="IRSSPL Thane Rink",
                address="Ghodbunder Road",
                city="Thane",
                district="Thane",
                state="Maharashtra",
                pin_code="400607",
                capacity=100,
                status="ACTIVE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(acad)
            db.flush()

            batch = Batch(
                academy_id=acad.academy_id,
                name="Thane League Squad",
                category="Inline Senior",
                schedule_summary="Daily 06:30",
                capacity=20,
                coach_user_code=co_ass_acc.user_code,
                status="ACTIVE",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(batch)
            db.flush()

            db.add(
                BatchEnrollment(
                    athlete_user_code=st1_acc.user_code,
                    academy_id=acad.academy_id,
                    batch_id=batch.batch_id,
                    enrollment_type="PRIMARY",
                    starts_on=date.today(),
                    status="ACTIVE",
                )
            )
            db.add_all(
                [
                    Membership(
                        person_id=st1_p.person_id,
                        user_code=st1_acc.user_code,
                        member_type="STUDENT",
                        academy_name=acad.name,
                        skate_type="INLINE",
                        valid_from=date.today(),
                        valid_until=date.today() + timedelta(days=365),
                        status="ACTIVE",
                    ),
                    Membership(
                        person_id=st2_p.person_id,
                        user_code=st2_acc.user_code,
                        member_type="STUDENT",
                        academy_name=acad.name,
                        skate_type="INLINE",
                        valid_from=date.today(),
                        valid_until=date.today() + timedelta(days=365),
                        status="ACTIVE",
                    ),
                ]
            )
            comp = Competition(
                event_code="IRSSPL-THN-OPEN",
                title="Thane Open",
                venue="Thane Rink",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=5),
                ends_at=datetime.now(timezone.utc) + timedelta(days=6),
                status="SCHEDULED",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(comp)

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            sessions = {
                "SA": AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp),
                "AD": AccountSession(account_id=ad_acc.account_id, mfa_verified=True, expires_at=exp),
                "ST1": AccountSession(account_id=st1_acc.account_id, mfa_verified=False, expires_at=exp),
                "CO1": AccountSession(account_id=co_ass_acc.account_id, mfa_verified=False, expires_at=exp),
                "CO2": AccountSession(account_id=co_unrel_acc.account_id, mfa_verified=False, expires_at=exp),
            }
            db.add_all(sessions.values())
            codes = ("safeguarding.review", "league.manage", "teams.manage", "teams.roster.approve")
            grants = db.scalars(select(Permission).where(Permission.permission_code.in_(codes))).all()
            db.add_all([AccountPermission(account_id=ad_acc.account_id, permission_id=p.permission_id) for p in grants])
            db.commit()

            acad_id = str(acad.academy_id)
            comp_id = str(comp.event_id)
            toks = {
                "SA": create_access_token(
                    subject_account_id=str(sa_acc.account_id),
                    user_code=sa_acc.user_code,
                    role_code="SUPER_ADMIN",
                    session_id=str(sessions["SA"].session_id),
                    mfa_verified=True,
                ),
                "AD": create_access_token(
                    subject_account_id=str(ad_acc.account_id),
                    user_code=ad_acc.user_code,
                    role_code="ADMIN",
                    session_id=str(sessions["AD"].session_id),
                    mfa_verified=True,
                ),
                "ST1": create_access_token(
                    subject_account_id=str(st1_acc.account_id),
                    user_code=st1_acc.user_code,
                    role_code="STUDENT",
                    session_id=str(sessions["ST1"].session_id),
                    mfa_verified=False,
                ),
                "CO1": create_access_token(
                    subject_account_id=str(co_ass_acc.account_id),
                    user_code=co_ass_acc.user_code,
                    role_code="COACH",
                    session_id=str(sessions["CO1"].session_id),
                    mfa_verified=False,
                ),
                "CO2": create_access_token(
                    subject_account_id=str(co_unrel_acc.account_id),
                    user_code=co_unrel_acc.user_code,
                    role_code="COACH",
                    session_id=str(sessions["CO2"].session_id),
                    mfa_verified=False,
                ),
            }

        # 1. Medical profile encrypted at rest & need-to-know coach scoping
        r_up = client.put(
            "/api/v1/safety/medical",
            headers={"Authorization": f"Bearer {toks['ST1']}"},
            json={
                "blood_group": "B+",
                "medical_details": "Mild exercise-induced asthma; carries inhaler",
                "allergies": "Penicillin",
                "emergency_contact_name": "Parent One",
                "emergency_contact_phone": "9811111111",
                "fitness_declared": True,
            },
        )
        assert r_up.status_code == 200

        with SessionLocal() as db:
            mp = db.scalar(select(MedicalProfile).where(MedicalProfile.athlete_user_code == "IRSSPL-ST-620001"))
            assert mp is not None
            assert mp.encrypted_medical_details is not None
            assert "asthma" not in mp.encrypted_medical_details

        # Assigned coach CAN read medical info; unrelated coach CANNOT
        r_co1_med = client.get(
            "/api/v1/safety/medical?target_user_code=IRSSPL-ST-620001",
            headers={"Authorization": f"Bearer {toks['CO1']}"},
        )
        assert r_co1_med.status_code == 200
        assert "inhaler" in r_co1_med.json()["medical_details"]

        r_co2_med = client.get(
            "/api/v1/safety/medical?target_user_code=IRSSPL-ST-620001",
            headers={"Authorization": f"Bearer {toks['CO2']}"},
        )
        assert r_co2_med.status_code == 403

        # 2. Safety checklist + urgent incident guardian alert + critical safeguarding escalation
        r_chk = client.post(
            "/api/v1/safety/checklists",
            headers={"Authorization": f"Bearer {toks['CO1']}"},
            json={
                "scope_type": "TRAINING_SESSION",
                "scope_ref": "Thane League Squad",
                "helmet_ok": True,
                "guards_ok": True,
                "skates_ok": True,
                "track_surface_ok": True,
                "first_aid_kit_ready": True,
            },
        )
        assert r_chk.status_code == 201
        assert r_chk.json()["passed"] is True

        r_inc = client.post(
            "/api/v1/safety/incidents",
            headers={"Authorization": f"Bearer {toks['CO1']}"},
            json={
                "athlete_user_code": "IRSSPL-ST-620001",
                "scope_type": "TRAINING",
                "severity": "HIGH",
                "is_safeguarding": False,
                "description": "Ankle sprain on turn 3",
                "first_aid_notes": "Ice pack applied",
            },
        )
        assert r_inc.status_code == 201
        assert r_inc.json()["guardian_alert_sent"] is True

        r_sg = client.post(
            "/api/v1/safety/incidents",
            headers={"Authorization": f"Bearer {toks['ST1']}"},
            json={
                "athlete_user_code": "IRSSPL-ST-620001",
                "scope_type": "SAFEGUARDING",
                "severity": "CRITICAL",
                "is_safeguarding": True,
                "description": "Confidential safeguarding escalation report",
            },
        )
        assert r_sg.status_code == 201
        assert r_sg.json()["status"] == "ESCALATED_SUPER_ADMIN"
        sg_id = r_sg.json()["incident_id"]

        # Admin cannot resolve critical safeguarding case; Super Admin can
        assert (
            client.post(
                f"/api/v1/safety/incidents/{sg_id}/actions",
                headers={"Authorization": f"Bearer {toks['AD']}"},
                json={"status": "RESOLVED", "resolution_notes": "Attempted resolve"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/safety/incidents/{sg_id}/actions",
                headers={"Authorization": f"Bearer {toks['SA']}"},
                json={"status": "RESOLVED", "resolution_notes": "Investigated by Safeguarding Officer"},
            ).status_code
            == 200
        )

        # 3. Activity restriction blocks competition entry until cleared
        r_rest = client.post(
            "/api/v1/safety/restrictions",
            headers={"Authorization": f"Bearer {toks['CO1']}"},
            json={"athlete_user_code": "IRSSPL-ST-620001", "reason": "Sprained ankle medical rest"},
        )
        assert r_rest.status_code == 201
        rest_id = r_rest.json()["restriction_id"]

        r_blocked = client.post(
            f"/api/v1/student/competitions/{comp_id}/enter",
            headers={"Authorization": f"Bearer {toks['ST1']}"},
            json={"category": "500m Sprint"},
        )
        assert r_blocked.status_code == 409
        assert r_blocked.json()["detail"]["code"] == "SAFETY_RESTRICTION_ACTIVE"

        r_clr = client.post(
            f"/api/v1/safety/restrictions/{rest_id}/clear",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={"clearance_note": "Doctor fitness clearance uploaded"},
        )
        assert r_clr.status_code == 200

        # 4. FR-LEA: Season, Academy Team, Nomination, Guardian Confirm, Lock & Replacement
        r_sea = client.post(
            "/api/v1/league/seasons",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "season_code": "MH-2026",
                "name": "Maharashtra Premier Season 2026",
                "start_date": "2026-10-01",
                "end_date": "2027-03-31",
            },
        )
        assert r_sea.status_code == 201
        sea_id = r_sea.json()["season_id"]

        r_team = client.post(
            "/api/v1/league/teams",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "season_id": sea_id,
                "academy_id": acad_id,
                "name": "Thane Rockets",
                "category": "Inline Senior",
                "coach_user_code": "IRSSPL-CO-620001",
                "max_size": 5,
            },
        )
        assert r_team.status_code == 201
        team_id = r_team.json()["team_id"]

        r_nom = client.post(
            f"/api/v1/league/teams/{team_id}/nominations",
            headers={"Authorization": f"Bearer {toks['CO1']}"},
            json={
                "athlete_user_code": "IRSSPL-ST-620001",
                "roster_role": "CAPTAIN",
                "trial_score": 94,
                "selection_rationale": "Top 500m trial time",
            },
        )
        assert r_nom.status_code == 201
        roster_id = r_nom.json()["roster_id"]

        # Cannot lock team before student/guardian confirmation
        assert (
            client.post(
                f"/api/v1/league/teams/{team_id}/lock",
                headers={"Authorization": f"Bearer {toks['AD']}"},
            ).status_code
            == 409
        )

        # Student confirms, then Admin locks team
        assert (
            client.post(
                f"/api/v1/league/rosters/{roster_id}/confirm",
                headers={"Authorization": f"Bearer {toks['ST1']}"},
            ).status_code
            == 200
        )
        r_lock = client.post(
            f"/api/v1/league/teams/{team_id}/lock",
            headers={"Authorization": f"Bearer {toks['AD']}"},
        )
        assert r_lock.status_code == 200
        assert r_lock.json()["status"] == "LOCKED"

        # Locked roster replacement preserves history
        r_rep = client.post(
            f"/api/v1/league/rosters/{roster_id}/replace",
            headers={"Authorization": f"Bearer {toks['AD']}"},
            json={
                "replacement_athlete_user_code": "IRSSPL-ST-620002",
                "reason": "Injury replacement",
                "expected_version": 3,
            },
        )
        assert r_rep.status_code == 200
        rosters = client.get(
            f"/api/v1/league/teams/{team_id}/rosters",
            headers={"Authorization": f"Bearer {toks['AD']}"},
        ).json()
        assert len(rosters) == 2
        statuses = {r["athlete_user_code"]: r["status"] for r in rosters}
        assert statuses["IRSSPL-ST-620001"] == "REPLACED"
        assert statuses["IRSSPL-ST-620002"] == "LOCKED"
    finally:
        app.dependency_overrides.clear()
