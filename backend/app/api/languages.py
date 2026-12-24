from fastapi import APIRouter
from pydantic import BaseModel

from app.core.languages import LANGUAGES, LanguageStatus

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
