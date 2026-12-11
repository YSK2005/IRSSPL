r"""
IRSSPL Transactional Outbox & Background Notification Worker (Phase 2 / Q77).

Polls `outbox_events` (`status = 'PENDING'`), dispatches emails/alerts via configured
integration adapters, and marks delivery attempts atomically.

Usage:
    cd services/api
    .\.venv\Scripts\python.exe ..\worker\worker.py --once
r"""
from __future__ import annotations

import argparse
import importlib
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
API_DIR = ROOT / "services" / "api"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.security import utcnow  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models import (  # noqa: E402, F401
    admin_ops,
    bil_fin_spn,
    coach_portal,
    com_prv_off,
    evt_res,
    iam,
    ops_extra,
    org_mem,
    registration,
    safe_lea,
    student_portal,
    superadmin,
)
from app.models.ops_extra import OutboxEvent  # noqa: E402
from app.services.integrations import send_email_message  # noqa: E402


def _publish_redis_signal(event_topic: str, event_id: str) -> bool:
    settings = get_settings()
    if not settings.redis_url or settings.environment in {"development", "test"}:
        return False
    try:
        redis_mod = importlib.import_module("redis")
        client = redis_mod.Redis.from_url(settings.redis_url, socket_connect_timeout=1.5)
        client.publish(
            "irsspl:outbox:sent",
            json.dumps({"topic": event_topic, "event_id": event_id}),
        )
        return True
    except Exception:
        return False


def process_pending_outbox(db: Session, *, batch_size: int = 25) -> dict[str, int]:
    stmt = (
        select(OutboxEvent)
        .where(OutboxEvent.status == "PENDING")
        .order_by(OutboxEvent.created_at.asc())
        .limit(batch_size)
    )
    if db.bind and db.bind.dialect.name != "sqlite":
        stmt = stmt.with_for_update(skip_locked=True)
    pending = db.scalars(stmt).all()

    processed = 0
    failed = 0
    for ev in pending:
        ev.attempts += 1
        try:
            payload = ev.payload_json or {}
            recipient = str(payload.get("requester_email") or payload.get("email") or "ops@irsspl.in")
            subject = f"[IRSSPL] {ev.topic.replace('_', ' ').title()}"
            body = json.dumps(payload, indent=2, default=str)
            send_email_message(to_email=recipient, subject=subject, body=body)
            ev.status = "SENT"
            ev.processed_at = utcnow()
            ev.last_error = None
            _publish_redis_signal(ev.topic, str(ev.event_id))
            processed += 1
        except Exception as exc:  # pragma: no cover - defensive retry marker
            ev.last_error = str(exc)[:500]
            if ev.attempts >= 5:
                ev.status = "FAILED"
            failed += 1
    db.commit()
    return {"checked": len(pending), "sent": processed, "failed": failed}


def main() -> None:
    parser = argparse.ArgumentParser(description="IRSSPL Outbox Worker")
    parser.add_argument("--once", action="store_true", help="Process one batch and exit")
    parser.add_argument("--interval", type=float, default=5.0, help="Poll interval seconds")
    args = parser.parse_args()

    while True:
        with SessionLocal() as db:
            summary = process_pending_outbox(db)
            if args.once:
                print("OUTBOX_WORKER_ONCE", summary)
                break
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
