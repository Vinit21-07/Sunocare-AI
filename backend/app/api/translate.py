import logging
import time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.core.languages import has_translation
from app.core.rate_limit import translate_rate_limiter
from app.db.session import get_db
from app.models.user import User
from app.providers.bhashini import BhashiniLanguageProvider
from app.providers.resilience import (
    CircuitOpenError,
    ProviderBackpressureError,
    call_with_fallback,
)
from app.providers.translate.base import (
    TranslationAuthError,
    TranslationNotConfigured,
    TranslationProvider,
    TranslationQuotaError,
    TranslationRateLimited,
    TranslationTimeout,
    TranslationUnavailable,
)
from app.providers.translate.factory import get_translation_provider
from app.schemas.translate import TranslateRequest, TranslateResponse
from app.services.capability_service import get_cached_translation, store_cached_translation

logger = logging.getLogger(__name__)

router = APIRouter(tags=["translate"])


def get_translation_provider_dep(
    settings: Settings = Depends(get_settings),
) -> TranslationProvider:
    """FastAPI dependency returning the active TranslationProvider."""
    return get_translation_provider(settings)


@router.post("/translate", response_model=TranslateResponse)
async def translate_text(
    payload: TranslateRequest,
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
    provider: TranslationProvider = Depends(get_translation_provider_dep),
) -> TranslateResponse:
    """Translate text between an available Indian language and English."""
    if not has_translation(payload.source_language) or not has_translation(payload.target_language):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Translation is not available for this language.", "code": "unsupported_translation_language", "errors": []},
        )

    if len(payload.text) > settings.TRANSLATE_MAX_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Text exceeds the maximum length of {settings.TRANSLATE_MAX_CHARS} characters.",
                "errors": [
                    {
                        "field": "text",
                        "message": f"Text must be {settings.TRANSLATE_MAX_CHARS} characters or fewer.",
                    }
                ],
            },
        )

    if not translate_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "Too many translation requests. Please wait a minute and try again.",
                "code": "rate_limited",
                "errors": [],
            },
        )

    start_time = time.monotonic()
    text_len = len(payload.text)
    cache_model = getattr(provider, "model", None) or settings.SARVAM_TRANSLATE_MODEL

    cached = get_cached_translation(
        db,
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        model=cache_model,
    )
    if cached is not None:
        return TranslateResponse(
            original_text=payload.text,
            translated_text=cached.translated_text,
            provider=cached.provider,
            model=cached.model,
            ai_generated=True,
            warnings=cached.warnings,
        )

    attempts = [
        (
            "primary",
            lambda: provider.translate(
                payload.text, payload.source_language, payload.target_language
            ),
        )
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
            (
                "bhashini",
                lambda: bhashini.translate(
                    payload.text, payload.source_language, payload.target_language
                ),
            )
        )

    try:
        result = await call_with_fallback(
            "translate",
            attempts,
            transient_exceptions=(TranslationTimeout, TranslationUnavailable, TranslationRateLimited),
            max_retries_per_provider=1,
        )
    except TranslationNotConfigured:
        logger.info(
            "translate_request status=not_configured len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Translation is not configured on this server. You can type or use a human interpreter.",
                "code": "ai_not_configured",
                "fallback_options": ["typing", "human_interpreter"],
                "errors": [],
            },
        ) from None
    except TranslationQuotaError:
        logger.warning(
            "translate_request status=quota_exceeded len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Translation service is temporarily unavailable due to quota limits.",
                "code": "ai_quota_exceeded",
                "errors": [],
            },
        ) from None
    except TranslationRateLimited:
        logger.warning(
            "translate_request status=rate_limited len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "Translation service is busy right now. Please try again shortly.",
                "code": "ai_rate_limited",
                "errors": [],
            },
        ) from None
    except TranslationTimeout:
        logger.warning(
            "translate_request status=timeout len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail={
                "detail": "Translation timed out. Please try again.",
                "code": "ai_timeout",
                "errors": [],
            },
        ) from None
    except ProviderBackpressureError:
        logger.warning(
            "translate_request status=backpressure len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Translation service is currently busy. Please retry shortly.",
                "code": "ai_backpressure",
                "errors": [],
            },
        ) from None
    except (TranslationAuthError, TranslationUnavailable, CircuitOpenError):
        logger.warning(
            "translate_request status=upstream_error len=%d src=%s tgt=%s",
            text_len,
            payload.source_language,
            payload.target_language,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "detail": "Translation service is temporarily unavailable. Please use original text, typing, or a human interpreter.",
                "code": "ai_unavailable",
                "fallback_options": ["typing", "human_interpreter"],
                "errors": [],
            },
        ) from None

    store_cached_translation(
        db,
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        result=result,
        retention_hours=settings.GUEST_RETENTION_HOURS,
    )

    latency_ms = int((time.monotonic() - start_time) * 1000)
    logger.info(
        "translate_request status=ok provider=%s len=%d src=%s tgt=%s latency_ms=%d",
        result.provider,
        text_len,
        payload.source_language,
        payload.target_language,
        latency_ms,
    )

    return TranslateResponse(
        original_text=payload.text,
        translated_text=result.translated_text,
        provider=result.provider,
        model=result.model,
        ai_generated=True,
        warnings=result.warnings,
    )
