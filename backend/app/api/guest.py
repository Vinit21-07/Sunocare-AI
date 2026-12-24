from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth import _client_ip, _set_session_cookie
from app.core.config import Settings, get_settings
from app.core.rate_limit import guest_resume_rate_limiter, guest_start_rate_limiter
from app.db.session import get_db
from app.services.guest_service import resume_guest_session, start_guest_session

router = APIRouter(prefix="/guest", tags=["guest"])


class GuestStartRequest(BaseModel):
    """Payload for starting a guest patient session."""

    language: str | None = None
    website: str | None = None  # Honeypot field: must remain empty


class GuestStartResponse(BaseModel):
    """Response for POST /api/guest/start."""

    access_code: str
    expires_at: datetime


class GuestResumeRequest(BaseModel):
    """Payload for resuming an existing guest session via access code."""

    access_code: str


@router.post("/start", response_model=GuestStartResponse, status_code=status.HTTP_201_CREATED)
def guest_start(
    payload: GuestStartRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GuestStartResponse:
    """Create a guest patient session and set the HttpOnly session cookie."""
    if payload.website and payload.website.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid request.",
        )

    ip_address = _client_ip(request)
    if not guest_start_rate_limiter.allow(ip_address):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many sessions started. Please wait before starting another.",
        )

    guest = start_guest_session(db, settings, language=payload.language)
    _set_session_cookie(response, guest, settings)
    assert guest.access_code is not None
    assert guest.guest_expires_at is not None
    return GuestStartResponse(
        access_code=guest.access_code,
        expires_at=guest.guest_expires_at,
    )


@router.post("/resume", response_model=GuestStartResponse)
def guest_resume(
    payload: GuestResumeRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GuestStartResponse:
    """Resume a guest session using an 8-character access code."""
    ip_address = _client_ip(request)
    if not guest_resume_rate_limiter.allow(ip_address):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many attempts. Please wait 15 minutes and try again.",
        )

    guest = resume_guest_session(db, payload.access_code)
    if guest is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Code not found or expired",
        )

    _set_session_cookie(response, guest, settings)
    assert guest.access_code is not None
    assert guest.guest_expires_at is not None
    return GuestStartResponse(
        access_code=guest.access_code,
        expires_at=guest.guest_expires_at,
    )
