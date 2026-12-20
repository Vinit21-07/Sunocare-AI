from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import get_current_user
from app.core.languages import LANGUAGES, LanguageStatus
from app.models.user import User

router = APIRouter(tags=["languages"])


class LanguageItemResponse(BaseModel):
    """Public representation of a language in the system."""

    code: str
    english_name: str
    native_name: str
    script: str
    status: LanguageStatus
    selectable: bool


@router.get("/languages", response_model=list[LanguageItemResponse])
def list_languages(_current_user: User = Depends(get_current_user)) -> list[LanguageItemResponse]:
    """Return all 23 languages from the single source of truth."""
    return [
        LanguageItemResponse(
            code=entry.code,
            english_name=entry.english_name,
            native_name=entry.native_name,
            script=entry.script,
            status=entry.status,
            selectable=entry.selectable,
        )
        for entry in LANGUAGES
    ]
