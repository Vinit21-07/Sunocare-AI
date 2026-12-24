import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import DUMMY_PASSWORD_HASH, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import RegisterRequest


class DuplicateEmailError(Exception):
    """Raised when attempting to register with an email that already exists."""


class InvalidCredentialsError(Exception):
    """Raised when login credentials are invalid or the account is inactive."""


def register_user(db: Session, payload: RegisterRequest) -> User:
    """Create a new user account with Argon2id password hashing."""
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise DuplicateEmailError("An account with this email already exists.")

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role,
        is_active=True,
        terms_accepted_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User:
    """Verify email and password with constant-work timing for unknown emails."""
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))

    if user is None:
        verify_password(password, DUMMY_PASSWORD_HASH)
        raise InvalidCredentialsError("Incorrect email or password")

    if not user.is_active or user.is_guest or not user.password_hash:
        verify_password(password, DUMMY_PASSWORD_HASH)
        raise InvalidCredentialsError("Incorrect email or password")

    if not verify_password(password, user.password_hash):
        raise InvalidCredentialsError("Incorrect email or password")

    return user


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    """Load a user by primary key UUID."""
    return db.scalar(select(User).where(User.id == user_id))
