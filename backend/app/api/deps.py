from datetime import datetime, timezone
import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import (
    SLIDING_RENEWAL_AGE_SECONDS,
    decode_access_token,
    set_auth_cookie,
)
from app.db.session import get_db
from app.models.user import User, UserRole
from app.services.auth_service import get_user_by_id


def get_current_user(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Read and verify the HttpOnly session cookie, returning the active User."""
    token = request.cookies.get(settings.COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    try:
        payload = decode_access_token(token, settings)
        user_id = uuid.UUID(str(payload.get("sub")))
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        ) from None

    user = get_user_by_id(db, user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )

    token_tv = payload.get("tv")
    if token_tv is not None and int(token_tv) != user.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )

    if user.is_guest and user.guest_expires_at and user.guest_expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )

    # Sliding renewal for remembered sessions older than 24 hours
    if payload.get("rem") is True and payload.get("iat") is not None:
        try:
            iat_ts = float(payload["iat"])
            age_seconds = datetime.now(timezone.utc).timestamp() - iat_ts
            if age_seconds >= SLIDING_RENEWAL_AGE_SECONDS:
                set_auth_cookie(
                    response,
                    user.id,
                    user.role.value,
                    settings,
                    token_version=user.token_version,
                    remember=True,
                )
        except (TypeError, ValueError):
            pass

    return user


def require_role(*allowed_roles: UserRole | str) -> Callable[[User], User]:
    """Return a FastAPI dependency enforcing that the current user has an allowed role."""
    normalized = {
        role.value if isinstance(role, UserRole) else str(role)
        for role in allowed_roles
    }

    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.value not in normalized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource",
            )
        return current_user

    return _role_checker
