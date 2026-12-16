from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.com_prv_off import Notification
from app.models.iam import Account


def send_portal_notification(
    db: Session,
    *,
    account_id: uuid.UUID | None,
    title: str,
    body: str,
    category: str = "SYSTEM",
    event_key: str | None = None,
) -> None:
    if account_id is None:
        return
    acc = db.get(Account, account_id)
    if acc is None:
        return
    db.add(
        Notification(
            account_id=account_id,
            user_code=acc.user_code,
            channel="IN_APP",
            event_key=(event_key or f"{category}:{uuid.uuid4().hex[:12]}")[:128],
            title=title[:160],
            message=body[:500],
            status="DELIVERED",
        )
    )
