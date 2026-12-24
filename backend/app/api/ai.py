from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.core.languages import tts_language_codes
from app.models.user import User

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status")
def ai_status(
    _current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Report whether AI capabilities are configured (does not validate keys remotely)."""
    provider_raw = settings.AI_PROVIDER.strip().lower()
    stt_available = settings.ai_configured
    translation_available = settings.translation_configured
    tts_available = settings.tts_configured
    return {
        "stt": {
            "available": stt_available,
            "provider": provider_raw if stt_available else None,
            "model": settings.SARVAM_STT_MODEL if stt_available else None,
        },
        "translation_configured": translation_available,
        "translation": {
            "available": translation_available,
            "provider": (settings.TRANSLATION_PROVIDER or settings.AI_PROVIDER).strip().lower()
            if translation_available
            else None,
            "model": settings.SARVAM_TRANSLATE_MODEL if translation_available else None,
        },
        "tts_configured": tts_available,
        "tts": {
            "available": tts_available,
            "provider": provider_raw if tts_available else None,
            "model": settings.SARVAM_TTS_MODEL if tts_available else None,
            "languages": tts_language_codes(),
        },
    }
