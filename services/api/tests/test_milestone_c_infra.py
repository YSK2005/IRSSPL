from __future__ import annotations

import importlib.util
import io
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.iam import Account, AccountSession, Person, Role
from app.models.ops_extra import OutboxEvent
from app.services.iam_service import ensure_roles_and_permissions
from app.services.object_storage import active_storage_backend, set_s3_client


class _FakeRedis:
    def __init__(self) -> None:
        self.sets: dict[str, dict[str, float]] = {}

    def zremrangebyscore(self, key: str, _min: str | float, max_score: float) -> int:
        bucket = self.sets.setdefault(key, {})
        to_del = [m for m, s in bucket.items() if s <= max_score]
        for m in to_del:
            del bucket[m]
        return len(to_del)

    def zcard(self, key: str) -> int:
        return len(self.sets.get(key, {}))

    def zadd(self, key: str, mapping: dict[str, float]) -> int:
        bucket = self.sets.setdefault(key, {})
        bucket.update(mapping)
        return len(mapping)

    def zrange(self, key: str, start: int, stop: int, withscores: bool = False):
        items = sorted(self.sets.get(key, {}).items(), key=lambda kv: kv[1])
        sl = items[start : stop + 1]
        return sl if withscores else [k for k, _ in sl]

    def pexpire(self, _key: str, _ms: int) -> bool:
        return True

    def scan_iter(self, match: str = "*"):
        prefix = match.rstrip("*")
        return [k for k in list(self.sets.keys()) if k.startswith(prefix)]

    def delete(self, *keys: str) -> int:
        for k in keys:
            self.sets.pop(k, None)
        return len(keys)


class _FakeS3Client:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], bytes] = {}

    def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str) -> None:
        assert ContentType
        self.objects[(Bucket, Key)] = Body

    def get_object(self, *, Bucket: str, Key: str) -> dict[str, io.BytesIO]:
        data = self.objects[(Bucket, Key)]
        return {"Body": io.BytesIO(data)}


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


def test_milestone_c_redis_rate_limiter_s3_storage_and_worker(tmp_path: Path, monkeypatch) -> None:
    fake_redis = _FakeRedis()
    fake_s3 = _FakeS3Client()
    rate_limiter.set_redis_client(fake_redis)
    rate_limiter.reset()
    set_s3_client(fake_s3)
    monkeypatch.setenv("S3_BUCKET", "irsspl-prod-test-bucket")
    monkeypatch.setenv("IRSSPL_OBJECT_STORE_DIR", str(tmp_path / "fallback_store"))
    get_settings.cache_clear()

    client, SessionLocal = _build_test_client()
    try:
        # 1. Health reports Redis + S3 active backends
        r_health = client.get("/api/v1/health")
        assert r_health.status_code == 200
        assert r_health.json()["rate_limiter_backend"] == "redis"
        assert r_health.json()["object_storage_backend"] == "s3"
        assert active_storage_backend() == "s3"

        # 2. Redis sliding window enforces limit & computes Retry-After
        assert rate_limiter.check("dist:test", limit=2, window_seconds=60) == (True, 0)
        assert rate_limiter.check("dist:test", limit=2, window_seconds=60) == (True, 0)
        allowed, retry_after = rate_limiter.check("dist:test", limit=2, window_seconds=60)
        assert allowed is False
        assert retry_after >= 1
        rate_limiter.reset()
        assert rate_limiter.check("dist:test", limit=2, window_seconds=60) == (True, 0)

        # 3. Upload & download through S3 adapter with RBAC
        with SessionLocal() as db:
            ensure_roles_and_permissions(db)
            roles = {r.role_code: r for r in db.scalars(select(Role)).all()}
            p1 = Person(full_name="S3 Owner", email="s3.owner@irsspl.test", mobile="9333330001")
            p2 = Person(full_name="S3 Other", email="s3.other@irsspl.test", mobile="9333330002")
            db.add_all([p1, p2])
            db.flush()
            a1 = Account(
                person_id=p1.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-730001",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            a2 = Account(
                person_id=p2.person_id,
                role_id=roles["STUDENT"].role_id,
                user_code="IRSSPL-ST-730002",
                password_hash=hash_password("Pass!1234"),
                status="ACTIVE",
            )
            db.add_all([a1, a2])
            db.flush()
            exp = datetime.now(timezone.utc) + timedelta(hours=2)
            s1 = AccountSession(account_id=a1.account_id, mfa_verified=False, expires_at=exp)
            s2 = AccountSession(account_id=a2.account_id, mfa_verified=False, expires_at=exp)
            db.add_all([s1, s2])
            db.commit()
            h1 = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(a1.account_id), user_code=a1.user_code, role_code='STUDENT', session_id=str(s1.session_id), mfa_verified=False)}"
            }
            h2 = {
                "Authorization": f"Bearer {create_access_token(subject_account_id=str(a2.account_id), user_code=a2.user_code, role_code='STUDENT', session_id=str(s2.session_id), mfa_verified=False)}"
            }

        pdf_bytes = b"%PDF-1.4\n%IRSSPL-S3-TEST\n%%EOF"
        intent = client.post(
            "/api/v1/files/upload-intent",
            headers=h1,
            json={
                "filename": "med_cert.pdf",
                "content_type": "application/pdf",
                "size_bytes": len(pdf_bytes),
                "category": "MEDICAL_CERT",
                "visibility": "PRIVATE",
            },
        )
        assert intent.status_code == 201
        file_id = intent.json()["file_id"]

        up = client.put(
            f"/api/v1/files/{file_id}/content",
            headers=h1,
            files={"file": ("med_cert.pdf", pdf_bytes, "application/pdf")},
        )
        assert up.status_code == 200
        assert len(fake_s3.objects) == 1

        # Private RBAC block for non-owner, allowed for owner
        assert client.get(f"/api/v1/files/{file_id}/download", headers=h2).status_code == 403
        dl = client.get(f"/api/v1/files/{file_id}/download", headers=h1)
        assert dl.status_code == 200
        assert dl.content == pdf_bytes

        # 4. Outbox worker processes pending events cleanly
        worker_path = Path(__file__).resolve().parents[2] / "worker" / "worker.py"
        spec = importlib.util.spec_from_file_location("irsspl_worker_mc", worker_path)
        assert spec and spec.loader
        worker_mod = importlib.util.module_from_spec(spec)
        sys.modules["irsspl_worker_mc"] = worker_mod
        spec.loader.exec_module(worker_mod)

        with SessionLocal() as db:
            db.add(
                OutboxEvent(
                    topic="MILESTONE_C_EMAIL",
                    aggregate_id="mc-outbox-1",
                    payload_json={"requester_email": "ops@irsspl.in", "note": "Worker test"},
                    status="PENDING",
                )
            )
            db.commit()
            summary = worker_mod.process_pending_outbox(db)
            assert summary["checked"] >= 1
            assert summary["sent"] >= 1
    finally:
        rate_limiter.set_redis_client(None)
        rate_limiter.reset()
        set_s3_client(None)
        monkeypatch.delenv("S3_BUCKET", raising=False)
        get_settings.cache_clear()
        app.dependency_overrides.clear()
