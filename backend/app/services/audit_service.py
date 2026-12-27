import hashlib
import uuid

from sqlalchemy.orm import Session

from app.models.security_audit import AuditLog

_FORBIDDEN_META_KEYS = frozenset(
    {
        "transcript",
        "transcript_original",
        "transcript_edited",
        "translation",
        "translation_en",
        "doctor_note",
        "doctor_reply_text",
        "doctor_reply_translated",
        "question_text",
        "answer_text",
        "password",
        "password_hash",
        "token",
        "email",
        "callback_phone",
    }
)


def hash_client_ip(ip_address: str | None) -> str | None:
    if not ip_address:
        return None
    return hashlib.sha256(ip_address.encode("utf-8")).hexdigest()


def log_audit_event(
    db: Session,
    *,
    action: str,
    actor_id: uuid.UUID | None = None,
    actor_role: str | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    outcome: str = "ok",
    ip_address: str | None = None,
    metadata: dict | None = None,
) -> None:
    """Persist an audit event containing metadata only — strips any medical/PII keys."""
    safe_meta = {
        k: v for k, v in (metadata or {}).items() if k.lower() not in _FORBIDDEN_META_KEYS
    }
    db.add(
        AuditLog(
            actor_id=actor_id,
            actor_role=actor_role,
            action=action[:64],
            resource_type=resource_type[:32] if resource_type else None,
            resource_id=str(resource_id)[:64] if resource_id is not None else None,
            outcome=outcome[:16],
            ip_hash=hash_client_ip(ip_address),
            metadata_json=safe_meta,
        )
    )
    db.commit()
