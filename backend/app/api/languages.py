from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.languages import LANGUAGES, LanguageStatus
from app.db.session import get_db
from app.providers.bhashini import BhashiniLanguageProvider
from app.services.capability_service import build_capability_matrix

router = APIRouter(tags=["languages"])


class LanguageItemResponse(BaseModel):
    """Public representation of a language including per-capability flags."""

    code: str
    english_name: str
    native_name: str
    script: str
    status: LanguageStatus
    selectable: bool
    cap_stt: bool
    cap_translate: bool
    cap_tts: bool


@router.get("/languages", response_model=list[LanguageItemResponse])
def list_languages() -> list[LanguageItemResponse]:
    """Return all 23 languages with capability flags (public, no personal data)."""
    return [
        LanguageItemResponse(
            code=entry.code,
            english_name=entry.english_name,
            native_name=entry.native_name,
            script=entry.script,
            status=entry.status,
            selectable=entry.selectable,
            cap_stt=entry.cap_stt,
            cap_translate=entry.cap_translate,
            cap_tts=entry.cap_tts,
        )
        for entry in LANGUAGES
    ]


class LanguageCapabilityResponse(BaseModel):
    """Capability entry per language, task, and provider."""

    language_code: str
    task: str
    provider: str
    supported: bool
    verification_status: str
    model_or_service_id: str | None = None


@router.get("/languages/capabilities", response_model=list[LanguageCapabilityResponse])
def list_language_capabilities(
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),  # noqa: ARG001
) -> list[LanguageCapabilityResponse]:
    """Return capability matrix per language, task, and configured provider."""
    bhashini = (
        BhashiniLanguageProvider(
            settings.BHASHINI_USER_ID,
            settings.BHASHINI_ULCA_API_KEY,
            pipeline_id=settings.BHASHINI_PIPELINE_ID,
            config_url=settings.BHASHINI_CONFIG_URL,
            inference_url=settings.BHASHINI_INFERENCE_URL,
        )
        if settings.bhashini_configured
        else None
    )
    rows = build_capability_matrix(settings, bhashini)
    return [LanguageCapabilityResponse(**row) for row in rows]
