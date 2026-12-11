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
from app.models.evt_res import CategoryTemplate, EventCategory, Race, RaceTiming
from app.models.iam import Account, AccountSession, Person, Role
from app.models.org_mem import BatchEnrollment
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


def test_step6_5_cms_notifications_privacy_legal_holds_and_offline_sync() -> None:
    client, SessionLocal = _build_test_client()
    try:
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}

            sa_p = Person(full_name="Super Admin", email="sa65@irsspl.test")
            ad_p = Person(full_name="Central Admin", email="ad65@irsspl.test")
            st_p = Person(full_name="Student User", email="st65@irsspl.test")
            co_p = Person(full_name="Coach User", email="co65@irsspl.test")
            db.add_all([sa_p, ad_p, st_p, co_p])
            db.flush()

            sa_acc = Account(
                person_id=sa_p.person_id,
                role_id=roles["SUPER_ADMIN"].role_id,
                user_code="IRSSPL-SA-650001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            ad_acc = Account(
                person_id=ad_p.person_id,
                role_id=roles["ADMIN"].role_id,
                user_code="IRSSPL-AD-650001",
                password_hash=hash_password("Pass!1234"),
                mfa_enabled=True,
                status="ACTIVE",
            )
            st_acc = Account(
                person_id=st_p.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-650001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            co_acc = Account(
                person_id=co_p.person_id,
                role_id=roles["COACH"].role_id,
                user_code="IRSSPL-CO-650001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([sa_acc, ad_acc, st_acc, co_acc])
            db.flush()

            comp = Competition(
                event_code="SYNC-OPEN-26",
                title="Sync Test Open",
                venue="Pune Track",
                event_tier="ORDINARY",
                starts_at=datetime.now(timezone.utc) + timedelta(days=1),
                ends_at=datetime.now(timezone.utc) + timedelta(days=2),
                status="PUBLISHED",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(comp)
            db.flush()

            acad = Academy(
                code="ACAD-PUN-65",
                name="IRSSPL Pune Sync Academy",
                address="Balewadi Track",
                city="Pune",
                district="Pune",
                state="Maharashtra",
                pin_code="411045",
                capacity=120,
                status="ACTIVE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(acad)
            db.flush()

            batch = Batch(
                academy_id=acad.academy_id,
                name="Pune Morning",
                category="Speed",
                schedule_summary="Daily 06:00-07:30",
                capacity=30,
                coach_user_code="IRSSPL-CO-650001",
                status="ACTIVE",
                created_by_account_id=ad_acc.account_id,
            )
            db.add(batch)
            db.flush()

            db.add(
                BatchEnrollment(
                    athlete_user_code="IRSSPL-ST-650001",
                    academy_id=acad.academy_id,
                    batch_id=batch.batch_id,
                    enrollment_type="PRIMARY",
                    starts_on=datetime.now(timezone.utc).date(),
                    status="ACTIVE",
                    approved_by_account_id=ad_acc.account_id,
                )
            )
            db.flush()

            tpl = CategoryTemplate(
                template_code="SYNC-300",
                name="Sync 300m",
                age_group="OPEN",
                gender="OPEN",
                skate_type="INLINE",
                created_by_account_id=sa_acc.account_id,
            )
            db.add(tpl)
            db.flush()

            ec = EventCategory(
                event_id=comp.event_id,
                template_id=tpl.template_id,
                category_name="Open 300m",
                distance_m=300,
            )
            db.add(ec)
            db.flush()

            race = Race(
                event_id=comp.event_id,
                event_category_id=ec.event_category_id,
                stage="FINAL",
                heat_number=1,
                track_name="Track-A",
                scheduled_at=datetime.now(timezone.utc) + timedelta(days=1),
            )
            db.add(race)
            db.flush()

            # Pre-existing official timing to test offline conflict routing
            db.add(
                RaceTiming(
                    race_id=race.race_id,
                    event_id=comp.event_id,
                    athlete_code="IRSSPL-ST-650001",
                    official_user_code="IRSSPL-AD-650001",
                    elapsed_ms=28000,
                )
            )

            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s_sa = AccountSession(account_id=sa_acc.account_id, mfa_verified=True, expires_at=exp)
            s_ad = AccountSession(account_id=ad_acc.account_id, mfa_verified=True, expires_at=exp)
            s_st = AccountSession(account_id=st_acc.account_id, mfa_verified=False, expires_at=exp)
            s_co = AccountSession(account_id=co_acc.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s_sa, s_ad, s_st, s_co])
            db.commit()

            ev_id = str(comp.event_id)
            race_id = str(race.race_id)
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
                    subject_account_id=str(st_acc.account_id),
                    user_code=st_acc.user_code,
                    role_code="STUDENT",
                    session_id=str(s_st.session_id),
                    mfa_verified=False,
                ),
                "CO": create_access_token(
                    subject_account_id=str(co_acc.account_id),
                    user_code=co_acc.user_code,
                    role_code="COACH",
                    session_id=str(s_co.session_id),
                    mfa_verified=False,
                ),
            }

        sa_hdr = {"Authorization": f"Bearer {toks['SA']}"}
        ad_hdr = {"Authorization": f"Bearer {toks['AD']}"}
        st_hdr = {"Authorization": f"Bearer {toks['ST']}"}
        co_hdr = {"Authorization": f"Bearer {toks['CO']}"}

        # 1. FR-COM: CMS draft hidden from public -> published visible; idempotent notifications & scoped export
        ann_id = client.post(
            "/api/v1/announcements",
            headers=ad_hdr,
            json={
                "slug": "mh-trials-2026",
                "title": "Maharashtra League Trials Open",
                "summary": "Official trial dates announced.",
                "body": "Register through your Student Portal.",
                "category": "COMPETITION",
            },
        ).json()["announcement_id"]
        assert client.get("/api/v1/public/announcements").json() == []
        client.post(f"/api/v1/announcements/{ann_id}/publish", headers=ad_hdr)
        assert len(client.get("/api/v1/public/announcements").json()) == 1

        n1 = client.post(
            "/api/v1/notifications",
            headers=ad_hdr,
            json={
                "target_user_code": "IRSSPL-ST-650001",
                "channel": "IN_APP",
                "event_key": "ev-open-65",
                "title": "Trials Open",
                "message": "Your academy trials open tomorrow.",
            },
        )
        assert n1.json()["deduplicated"] is False
        n2 = client.post(
            "/api/v1/notifications",
            headers=ad_hdr,
            json={
                "target_user_code": "IRSSPL-ST-650001",
                "channel": "IN_APP",
                "event_key": "ev-open-65",
                "title": "Trials Open",
                "message": "Your academy trials open tomorrow.",
            },
        )
        assert n2.json()["deduplicated"] is True
        assert len(client.get("/api/v1/notifications", headers=st_hdr).json()) == 1

        # Unauthorized export blocked; permitted export returns CSV
        assert client.get("/api/v1/reports/export?report_type=MEMBERSHIPS", headers=st_hdr).status_code == 403
        r_csv = client.get("/api/v1/reports/export?report_type=RESULTS", headers=st_hdr)
        assert r_csv.status_code == 200
        assert "athlete_code" in r_csv.text

        # 2. FR-PRV: Policy versioning, legal hold blocking deletion, then release
        assert (
            client.post(
                "/api/v1/policies",
                headers=sa_hdr,
                json={
                    "policy_type": "PRIVACY",
                    "version_code": "v1.1",
                    "title": "IRSSPL Privacy Notice",
                    "content": "Data minimization and child safeguarding compliance policy.",
                },
            ).status_code
            == 201
        )
        assert len(client.get("/api/v1/policies/current").json()) == 1

        hold_id = client.post(
            "/api/v1/legal-holds",
            headers=ad_hdr,
            json={"user_code": "IRSSPL-ST-650001", "reason": "Pending protest financial audit"},
        ).json()["hold_id"]

        priv_id = client.post(
            "/api/v1/privacy/requests",
            headers=st_hdr,
            json={"request_type": "DELETION", "details": "Delete my account"},
        ).json()["request_id"]

        # Deletion blocked by active legal hold
        r_del_block = client.post(
            f"/api/v1/privacy/requests/{priv_id}/decision",
            headers=ad_hdr,
            json={"decision": "COMPLETED", "decision_note": "Attempt completion"},
        )
        assert r_del_block.status_code == 409
        assert r_del_block.json()["detail"]["code"] == "LEGAL_HOLD_ACTIVE"

        client.post(f"/api/v1/legal-holds/{hold_id}/release", headers=sa_hdr)
        assert (
            client.post(
                f"/api/v1/privacy/requests/{priv_id}/decision",
                headers=ad_hdr,
                json={"decision": "COMPLETED", "decision_note": "Eligible records deleted"},
            ).status_code
            == 200
        )

        # 3. FR-OFF: Offline sync deduplication, revoked official rejection, and conflict routing
        r_boot = client.get("/api/v1/sync/bootstrap", headers=co_hdr)
        assert r_boot.status_code == 200

        # Offline attendance sync + replay dedupe
        r_sync1 = client.post(
            "/api/v1/sync/operations",
            headers=co_hdr,
            json={
                "device_id": "tablet-track-1",
                "idempotency_key": "off-att-1",
                "entity_type": "ATTENDANCE",
                "payload": {
                    "user_code": "IRSSPL-ST-650001",
                    "batch_name": "Pune Morning",
                    "session_date": "2026-12-07",
                    "status": "PRESENT",
                },
            },
        )
        assert r_sync1.status_code == 200
        assert r_sync1.json()["status"] == "ACCEPTED"
        assert (
            client.post(
                "/api/v1/sync/operations",
                headers=co_hdr,
                json={
                    "device_id": "tablet-track-1",
                    "idempotency_key": "off-att-1",
                    "entity_type": "ATTENDANCE",
                    "payload": {
                        "user_code": "IRSSPL-ST-650001",
                        "batch_name": "Pune Morning",
                        "session_date": "2026-12-07",
                        "status": "PRESENT",
                    },
                },
            ).json()["deduplicated"]
            is True
        )

        # Unappointed coach syncing official RACE_TIMING rejected on reconnect (403)
        assert (
            client.post(
                "/api/v1/sync/operations",
                headers=co_hdr,
                json={
                    "device_id": "tablet-track-1",
                    "idempotency_key": "off-rt-unauth",
                    "entity_type": "RACE_TIMING",
                    "payload": {
                        "race_id": race_id,
                        "event_id": ev_id,
                        "athlete_code": "IRSSPL-ST-650001",
                        "elapsed_ms": 27990,
                    },
                },
            ).status_code
            == 403
        )

        # Appoint coach as official, then sync conflicting official timing -> CONFLICT routed for Admin review
        client.post(
            f"/api/v1/competitions/{ev_id}/officials",
            headers=ad_hdr,
            json={"user_code": "IRSSPL-CO-650001", "duty": "TIMING_OPERATOR"},
        )
        r_conf_sync = client.post(
            "/api/v1/sync/operations",
            headers=co_hdr,
            json={
                "device_id": "tablet-track-1",
                "idempotency_key": "off-rt-conflict",
                "entity_type": "RACE_TIMING",
                "payload": {
                    "race_id": race_id,
                    "event_id": ev_id,
                    "athlete_code": "IRSSPL-ST-650001",
                    "elapsed_ms": 27950,
                },
            },
        )
        assert r_conf_sync.status_code == 200
        assert r_conf_sync.json()["status"] == "CONFLICT"

        conflicts = client.get("/api/v1/sync/conflicts", headers=ad_hdr).json()
        assert len(conflicts) == 1
        assert (
            client.post(
                f"/api/v1/sync/conflicts/{conflicts[0]['operation_id']}/resolve",
                headers=ad_hdr,
                json={"resolution": "KEEP_SERVER", "note": "Server official watch retained"},
            ).json()["status"]
            == "REJECTED"
        )
    finally:
        app.dependency_overrides.clear()
