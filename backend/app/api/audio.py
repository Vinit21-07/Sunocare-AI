from dataclasses import asdict

from fastapi import APIRouter, Depends, File, UploadFile

from app.api.deps import require_role
from app.core.config import Settings, get_settings
from app.models.user import User, UserRole
from app.services.audio_service import check_uploaded_audio

router = APIRouter(prefix="/audio", tags=["audio"])


@router.post("/check")
async def check_audio(
    audio: UploadFile = File(...),
    _current_user: User = Depends(require_role(UserRole.PATIENT)),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Validate and normalise an uploaded audio recording without persisting it."""
    result = await check_uploaded_audio(audio, settings)
    return asdict(result)
