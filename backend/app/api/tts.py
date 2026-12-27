import logging
import time

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.core.config import Settings, get_settings
from app.core.languages import has_tts
from app.core.rate_limit import tts_rate_limiter
from app.db.session import get_db
from app.models.user import User
from app.providers.bhashini import BhashiniLanguageProvider
from app.providers.resilience import (
    CircuitOpenError,
    ProviderBackpressureError,
    call_with_fallback,
)
from app.providers.tts.base import (
    TTSAuthError,
    TTSLanguageUnsupported,
    TTSNotConfigured,
    TTSProvider,
    TTSQuotaError,
    TTSRateLimited,
    TTSTimeout,
    TTSUnavailable,
)
from app.providers.tts.factory import get_tts_provider
from app.services.intake_service import get_or_create_open_draft

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/tts", tags=["tts"])

_PACE_MIN = 0.75
_PACE_MAX = 1.25


class TTSRequest(BaseModel):
    text: str
    language: str
    pace: float = 1.0

    @field_validator("text")
    @classmethod
    def validate_text(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Text cannot be empty.")
        return stripped

    @field_validator("pace")
    @classmethod
    def clamp_pace(cls, v: float) -> float:
        return max(_PACE_MIN, min(_PACE_MAX, v))


class ReadbackConfirmRequest(BaseModel):
    confirmed: bool = True


def get_tts_provider_dep(settings: Settings = Depends(get_settings)) -> TTSProvider:
    """FastAPI dependency returning the active TTSProvider."""
    return get_tts_provider(settings)


@router.post("")
async def synthesize_speech(
    payload: TTSRequest,
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    provider: TTSProvider = Depends(get_tts_provider_dep),
) -> Response:
    """Convert text to speech. Returns raw WAV bytes. Nothing is stored server-side."""
    # Length limit
    if len(payload.text) > settings.TTS_MAX_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Text exceeds the {settings.TTS_MAX_CHARS}-character limit.",
                "code": "tts_text_too_long",
                "errors": [{"field": "text", "message": f"Maximum {settings.TTS_MAX_CHARS} characters."}],
            },
        )

    # Language must have TTS capability
    if not has_tts(payload.language):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Text-to-speech is not available for language '{payload.language}'.",
                "code": "tts_language_unsupported",
                "errors": [],
            },
        )

    # Rate limit
    if not tts_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "Too many TTS requests. Please wait a minute and try again.",
                "code": "rate_limited",
                "errors": [],
            },
        )

    text_len = len(payload.text)
    start = time.monotonic()

    attempts = [
        ("primary", lambda: provider.synthesize(payload.text, payload.language, payload.pace))
    ]
    if settings.bhashini_configured:
        bhashini = BhashiniLanguageProvider(
            settings.BHASHINI_USER_ID,
            settings.BHASHINI_ULCA_API_KEY,
            pipeline_id=settings.BHASHINI_PIPELINE_ID,
            config_url=settings.BHASHINI_CONFIG_URL,
            inference_url=settings.BHASHINI_INFERENCE_URL,
        )
        attempts.append(
            ("bhashini", lambda: bhashini.synthesize(payload.text, payload.language, payload.pace))
        )

    try:
        result = await call_with_fallback(
            "tts",
            attempts,
            transient_exceptions=(TTSTimeout, TTSUnavailable, TTSRateLimited),
            max_retries_per_provider=1,
        )
    except TTSNotConfigured:
        logger.info("tts_request status=not_configured lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Text-to-speech is not configured on this server.",
                "code": "ai_not_configured",
                "errors": [],
            },
        ) from None
    except TTSLanguageUnsupported:
        logger.info("tts_request status=lang_unsupported lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Text-to-speech is not supported for language '{payload.language}'.",
                "code": "tts_language_unsupported",
                "errors": [],
            },
        ) from None
    except TTSRateLimited:
        logger.warning("tts_request status=provider_rate_limited lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "TTS service is busy. Please try again shortly.",
                "code": "ai_rate_limited",
                "errors": [],
            },
        ) from None
    except TTSQuotaError:
        logger.warning("tts_request status=quota_exceeded lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "TTS service is temporarily unavailable due to quota limits.",
                "code": "ai_quota_exceeded",
                "errors": [],
            },
        ) from None
    except TTSTimeout:
        logger.warning("tts_request status=timeout lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail={
                "detail": "TTS request timed out. Please try again.",
                "code": "ai_timeout",
                "errors": [],
            },
        ) from None
    except ProviderBackpressureError:
        logger.warning("tts_request status=backpressure lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Speech service is currently busy. Please retry shortly.",
                "code": "ai_backpressure",
                "errors": [],
            },
        ) from None
    except (TTSAuthError, TTSUnavailable, CircuitOpenError):
        logger.warning("tts_request status=upstream_error lang=%s len=%d", payload.language, text_len)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "detail": "TTS service is temporarily unavailable. Please try again.",
                "code": "ai_unavailable",
                "errors": [],
            },
        ) from None

    latency_ms = int((time.monotonic() - start) * 1000)
    # Log only metadata — never the text content
    logger.info(
        "tts_request status=ok provider=%s model=%s lang=%s len=%d pace=%.2f latency_ms=%d",
        result.provider,
        result.model,
        payload.language,
        text_len,
        payload.pace,
        latency_ms,
    )

    return Response(
        content=result.audio_bytes,
        media_type=result.mime,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-AI-Generated": "true",
        },
    )


@router.post("/readback-confirm")
def confirm_readback(
    _payload: ReadbackConfirmRequest,
    current_user: User = Depends(require_role("patient")),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Record that the patient confirmed the read-back on the review screen."""
    from datetime import datetime, timezone

    draft = get_or_create_open_draft(db, current_user)
    draft.readback_confirmed_at = datetime.now(timezone.utc)
    db.commit()
    return {"readback_confirmed_at": draft.readback_confirmed_at.isoformat()}
