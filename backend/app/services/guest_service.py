import logging
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.languages import is_selectable
from app.models.idempotency import IdempotencyRecord
from app.models.language_capability import TranslationCache
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole

logger = logging.getLogger(__name__)

ACCESS_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
ACCESS_CODE_LENGTH = 8


def generate_access_code() -> str:
    """Generate an 8-character ambiguous-free access code using secrets."""
    return "".join(secrets.choice(ACCESS_CODE_ALPHABET) for _ in range(ACCESS_CODE_LENGTH))


def normalize_access_code(raw_code: str) -> str:
    """Normalize a user-entered access code (uppercase, strip dashes and spaces)."""
    return raw_code.strip().upper().replace("-", "").replace(" ", "")


def _unique_access_code(db: Session) -> str:
    for _ in range(10):
        code = generate_access_code()
        exists = db.scalar(select(User.id).where(User.access_code == code))
        if exists is None:
            return code
    raise RuntimeError("Could not generate a unique guest access code.")


def start_guest_session(
    db: Session,
    settings: Settings,
    language: str | None = None,
) -> User:
    """Create an ephemeral guest patient user and empty/initial PatientProfile."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=settings.GUEST_RETENTION_HOURS)
    code = _unique_access_code(db)

    guest = User(
        email=None,
        password_hash=None,
        full_name="Guest Patient",
        role=UserRole.PATIENT,
        is_active=True,
        is_guest=True,
        guest_expires_at=expires_at,
        access_code=code,
        terms_accepted_at=now,
    )
    db.add(guest)
    db.flush()

    preferred_lang = language.strip() if language and is_selectable(language.strip()) else None
    profile = PatientProfile(
        user_id=guest.id,
        preferred_language=preferred_lang,
        date_of_birth=None,
    )
    db.add(profile)
    db.commit()
    db.refresh(guest)
    return guest


def resume_guest_session(db: Session, raw_code: str) -> User | None:
    """Find an active, non-expired guest user by normalized access code."""
    normalized = normalize_access_code(raw_code)
    if len(normalized) != ACCESS_CODE_LENGTH:
        return None
    if any(ch not in ACCESS_CODE_ALPHABET for ch in normalized):
        return None

    now = datetime.now(timezone.utc)
    guest = db.scalar(
        select(User).where(
            User.access_code == normalized,
            User.is_guest.is_(True),
            User.is_active.is_(True),
        )
    )
    if guest is None:
        return None
    if guest.guest_expires_at is None or guest.guest_expires_at <= now:
        return None
    return guest


def purge_expired_guests(db: Session) -> int:
    """Delete expired guest users (cascading profiles and consultations). Logs only count."""
    now = datetime.now(timezone.utc)
    result = db.execute(
        delete(User).where(
            User.is_guest.is_(True),
            User.guest_expires_at.is_not(None),
            User.guest_expires_at <= now,
        )
    )
    db.execute(delete(TranslationCache).where(TranslationCache.expires_at <= now))
    db.execute(delete(IdempotencyRecord).where(IdempotencyRecord.expires_at <= now))
    db.commit()
    deleted_count = int(result.rowcount or 0)
    if deleted_count > 0:
        logger.info("guest_purge deleted_count=%d", deleted_count)
    return deleted_count
