from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.core.languages import get_language, is_selectable
from app.core.rate_limit import login_rate_limiter
from app.core.security import decode_access_token, hash_password, set_auth_cookie, verify_password
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.auth import ChangePasswordRequest, LoginRequest, RegisterRequest, UserResponse
from app.services.audit_service import log_audit_event
from app.services.auth_service import (
    DuplicateEmailError,
    InvalidCredentialsError,
    authenticate_user,
    register_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class SpeakingLanguageRequest(BaseModel):
    language: Literal["en-IN", "hi-IN", "mr-IN"]


class InterfaceLanguageRequest(BaseModel):
    language: str

    @field_validator("language")
    @classmethod
    def validate_language(cls, value: str) -> str:
        code = value.strip()
        if get_language(code) is None or not is_selectable(code):
            raise ValueError("Choose an available interface language.")
        return code


def _set_session_cookie(
    response: Response,
    user: User,
    settings: Settings,
    *,
    remember: bool = False,
) -> None:
    set_auth_cookie(
        response,
        user.id,
        user.role.value,
        settings,
        token_version=user.token_version,
        remember=remember,
    )


def _client_ip(request: Request, settings: Settings | None = None) -> str:
    """Extract client IP safely behind Render's reverse proxy when TRUST_PROXY_HEADERS is enabled."""
    cfg = settings or get_settings()
    if cfg.TRUST_PROXY_HEADERS:
        forwarded_for = request.headers.get("x-forwarded-for", "").strip()
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserResponse:
    """Register a new doctor account (checks invite code when configured) and set session cookie."""
    invite_codes = settings.doctor_invite_codes_set
    if settings.REQUIRE_DOCTOR_INVITE_CODE or invite_codes:
        supplied = (payload.invite_code or "").strip()
        if not supplied or (invite_codes and supplied not in invite_codes):
            log_audit_event(
                db,
                action="doctor_register_invite_rejected",
                actor_role="doctor",
                outcome="denied",
                ip_address=_client_ip(request, settings),
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": "A valid doctor invite code is required to register.",
                    "code": "invalid_invite_code",
                    "errors": [{"field": "invite_code", "message": "Enter a valid doctor invite code."}],
                },
            )

    try:
        user = register_user(db, payload)
    except DuplicateEmailError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": str(exc),
                "errors": [{"field": "email", "message": str(exc)}],
            },
        ) from None

    if settings.REQUIRE_DOCTOR_VERIFICATION:
        user.is_verified = False
        db.add(user)
        db.commit()
        db.refresh(user)

    log_audit_event(
        db,
        action="doctor_register",
        actor_id=user.id,
        actor_role=user.role.value,
        resource_type="user",
        resource_id=str(user.id),
        ip_address=_client_ip(request, settings),
        metadata={"is_verified": user.is_verified},
    )
    _set_session_cookie(response, user, settings, remember=payload.remember)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=UserResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserResponse:
    """Authenticate user credentials, enforce rate limiting, and set session cookie."""
    ip_address = _client_ip(request)
    if login_rate_limiter.is_blocked(payload.email, ip_address):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please try again in 15 minutes.",
        )

    try:
        user = authenticate_user(db, payload.email, payload.password)
    except InvalidCredentialsError:
        login_rate_limiter.record_failure(payload.email, ip_address)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        ) from None

    login_rate_limiter.reset(payload.email, ip_address)
    _set_session_cookie(response, user, settings, remember=payload.remember)
    return UserResponse.model_validate(user)


@router.post("/logout")
def logout(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Clear the HttpOnly session cookie."""
    response.delete_cookie(
        key=settings.COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return {"detail": "Signed out"}


@router.post("/logout-all")
def logout_all(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Invalidate all existing sessions for the current user by bumping token_version."""
    current_user.token_version += 1
    db.add(current_user)
    db.commit()
    response.delete_cookie(
        key=settings.COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return {"detail": "Signed out everywhere"}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Change the current doctor's password and invalidate their other sessions."""
    if current_user.role != UserRole.DOCTOR:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor account required.")
    if not current_user.password_hash or not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    token = request.cookies.get(settings.COOKIE_NAME)
    remember = bool(token and decode_access_token(token, settings).get("rem") is True)

    current_user.password_hash = hash_password(payload.new_password)
    current_user.token_version += 1
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    _set_session_cookie(response, current_user, settings, remember=remember)
    return {"detail": "Password updated. Other sessions have been signed out."}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Return the currently authenticated user."""
    return UserResponse.model_validate(current_user)


@router.put("/interface-language")
def update_interface_language(
    payload: InterfaceLanguageRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Save the doctor's preferred interface language to the account."""
    if current_user.role != UserRole.DOCTOR:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor account required.")
    current_user.interface_language = payload.language
    db.add(current_user)
    db.commit()
    return {"interface_language": payload.language}


@router.put("/speaking-language")
def update_speaking_language(
    payload: SpeakingLanguageRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Remember a doctor's selected dictation language."""
    if current_user.role != UserRole.DOCTOR:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor account required.")
    current_user.speaking_language = payload.language
    db.add(current_user)
    db.commit()
    return {"speaking_language": payload.language}
