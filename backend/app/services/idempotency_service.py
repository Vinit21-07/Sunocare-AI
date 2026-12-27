import hashlib
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.idempotency import IdempotencyRecord


def compute_request_hash(payload: Any) -> str:
    serialized = json.dumps(payload, sort_keys=True, default=str, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def get_idempotent_response(
    db: Session,
    *,
    scope: str,
    actor_id: uuid.UUID,
    idempotency_key: str | None,
    payload: Any,
) -> dict | None:
    """Return cached response if key matches; raise 409 if reused with a different payload."""
    if not idempotency_key or not idempotency_key.strip():
        return None
    key = idempotency_key.strip()[:128]
    req_hash = compute_request_hash(payload)
    now = datetime.now(UTC)

    record = db.scalar(
        select(IdempotencyRecord).where(
            IdempotencyRecord.scope == scope,
            IdempotencyRecord.actor_id == actor_id,
            IdempotencyRecord.idempotency_key == key,
            IdempotencyRecord.expires_at > now,
        )
    )
    if record is None:
        return None
    if record.request_hash != req_hash:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Idempotency-Key was already used with a different request payload.",
                "code": "idempotency_key_conflict",
                "errors": [],
            },
        )
    return record.response_body


def save_idempotent_response(
    db: Session,
    *,
    scope: str,
    actor_id: uuid.UUID,
    idempotency_key: str | None,
    payload: Any,
    status_code: int,
    response_body: dict,
    retention_hours: int = 72,
) -> None:
    """Persist response for an Idempotency-Key within retention_hours."""
    if not idempotency_key or not idempotency_key.strip():
        return
    key = idempotency_key.strip()[:128]
    req_hash = compute_request_hash(payload)
    expires_at = datetime.now(UTC) + timedelta(hours=max(1, retention_hours))

    existing = db.scalar(
        select(IdempotencyRecord).where(
            IdempotencyRecord.scope == scope,
            IdempotencyRecord.actor_id == actor_id,
            IdempotencyRecord.idempotency_key == key,
        )
    )
    if existing is None:
        db.add(
            IdempotencyRecord(
                scope=scope,
                actor_id=actor_id,
                idempotency_key=key,
                request_hash=req_hash,
                status_code=status_code,
                response_body=response_body,
                expires_at=expires_at,
            )
        )
    else:
        existing.request_hash = req_hash
        existing.status_code = status_code
        existing.response_body = response_body
        existing.expires_at = expires_at
    db.commit()
