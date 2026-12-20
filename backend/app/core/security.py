import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import Settings

logger = logging.getLogger(__name__)

_password_hasher = PasswordHasher(type=Type.ID)

# Pre-computed Argon2id hash used to equalize timing when a login email is unknown.
DUMMY_PASSWORD_HASH = _password_hasher.hash("dummy-timing-equalization-secret-123")


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(user_id: uuid.UUID, role: str, settings: Settings) -> str:
    """Create a signed HS256 JWT containing user id and role."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": expires_at,
    }
    return jwt.encode(payload, settings.BACKEND_SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    """Decode and verify an HS256 JWT access token."""
    return jwt.decode(
        token,
        settings.BACKEND_SECRET_KEY,
        algorithms=["HS256"],
        options={"require": ["sub", "role", "exp"]},
    )


def validate_secret_key_at_startup(settings: Settings) -> None:
    """Warn in development or refuse to start in production if BACKEND_SECRET_KEY is unsafe."""
    key = settings.BACKEND_SECRET_KEY.strip()
    is_insecure = not key or key == "replace-with-generated-value"
    if not is_insecure:
        return

    if settings.ENVIRONMENT.strip().lower() == "production":
        raise RuntimeError(
            "BACKEND_SECRET_KEY must be set to a strong random secret when ENVIRONMENT=production."
        )

    logger.warning(
        "BACKEND_SECRET_KEY is using the default placeholder value. "
        "Generate a strong key before deploying."
    )
