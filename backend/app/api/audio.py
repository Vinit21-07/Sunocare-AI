import logging
import math
import re
from dataclasses import asdict
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.core.config import Settings, get_settings
from app.core.languages import has_stt
from app.core.rate_limit import stt_rate_limiter
from app.db.session import get_db
from app.models.audio_segment_receipt import AudioSegmentReceipt
from app.models.consultation import Consultation, ConsultationStatus
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.providers.stt.base import (
    ProviderAuthError,
    ProviderBadAudio,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    SpeechToTextProvider,
)
from app.providers.stt.factory import get_stt_provider
from app.services.audio_service import check_uploaded_audio, normalized_audio_temp_file
from app.services.intake_service import get_or_create_open_draft

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/audio", tags=["audio"])


def get_stt_provider_dep(settings: Settings = Depends(get_settings)) -> SpeechToTextProvider:
    """FastAPI dependency returning the active SpeechToTextProvider."""
    return get_stt_provider(settings)


@router.get("/limits")
def audio_limits(
    _current_user: User = Depends(require_role(UserRole.PATIENT)),
    settings: Settings = Depends(get_settings),
) -> dict[str, int]:
    """Return configured audio upload limits for the frontend recorder."""
    return {
        "max_seconds": settings.audio_segment_max_seconds,
        "max_bytes": settings.AUDIO_MAX_BYTES,
    }


@router.post("/check")
async def check_audio(
    audio: UploadFile = File(...),
    _current_user: User = Depends(require_role(UserRole.PATIENT)),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Validate and normalise an uploaded audio recording without persisting it."""
    result = await check_uploaded_audio(audio, settings)
    return asdict(result)


@router.post("/transcribe")
async def transcribe_audio(
    audio: UploadFile = File(...),
    language: str | None = Form(default=None),
    consultation_id: UUID | None = Form(default=None),
    session_id: str | None = Form(default=None),
    seq: int | None = Form(default=None, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    stt_provider: SpeechToTextProvider = Depends(get_stt_provider_dep),
) -> dict[str, object]:
    """Transcribe one short segment without persisting its audio bytes."""
    if current_user.role not in (UserRole.PATIENT, UserRole.DOCTOR):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

    if not stt_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "detail": "Too many transcription requests. Please wait a minute and try again.",
                "code": "rate_limited",
                "errors": [],
            },
        )

    if seq is not None and (not session_id or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", session_id)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "A valid recording session is required for segment uploads.", "code": "invalid_audio_session", "errors": []},
        )

    if current_user.role == UserRole.DOCTOR:
        if consultation_id is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": "Choose the consultation before using voice typing.", "code": "consultation_required", "errors": []},
            )
        consultation = db.scalar(
            select(Consultation).where(
                Consultation.id == consultation_id,
                Consultation.doctor_id == current_user.id,
                Consultation.status != ConsultationStatus.DRAFT,
            )
        )
        preferred_language = language or current_user.speaking_language or "en-IN"
        if preferred_language not in {"en-IN", "hi-IN", "mr-IN"}:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": "Choose English, Hindi, or Marathi for doctor dictation.", "code": "unsupported_dictation_language", "errors": []},
            )
        current_user.speaking_language = preferred_language
    else:
        consultation = get_or_create_open_draft(db, current_user)
        profile = db.scalar(
            select(PatientProfile).where(PatientProfile.user_id == current_user.id)
        )
        configured_language = consultation.patient_language or (profile.preferred_language if profile else None)
        preferred_language = language or configured_language
        if language and configured_language and language != configured_language:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": "The recording language must match the selected patient language.", "code": "language_mismatch", "errors": []},
            )

    if consultation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
    if not preferred_language:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Choose your speaking language first.",
                "code": "missing_preferred_language",
                "errors": [],
            },
        )

    if current_user.role == UserRole.PATIENT and not has_stt(preferred_language):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Speech recognition is not available for this language.", "code": "unsupported_stt_language", "errors": []},
        )

    if current_user.role == UserRole.PATIENT and not consultation.patient_language:
        consultation.patient_language = preferred_language
        db.commit()

    async with normalized_audio_temp_file(audio, settings) as (wav_path, audio_meta):
        receipt: AudioSegmentReceipt | None = None
        if session_id is not None and seq is not None:
            receipt = db.scalar(
                select(AudioSegmentReceipt).where(
                    AudioSegmentReceipt.consultation_id == consultation.id,
                    AudioSegmentReceipt.session_id == session_id,
                    AudioSegmentReceipt.seq == seq,
                )
            )
            if receipt is not None and receipt.transcript is not None:
                return {
                    "transcript": receipt.transcript,
                    "empty": not bool(receipt.transcript),
                    "language_code": preferred_language,
                    "provider": "cached",
                    "model": "cached",
                    "request_id": None,
                    "duration_seconds": receipt.duration_seconds,
                    "ai_generated": True,
                    "seq": seq,
                }

        segment_seconds = max(1, math.ceil(audio_meta.duration_seconds))
        if receipt is None:
            locked_consultation = db.scalar(
                select(Consultation)
                .where(Consultation.id == consultation.id)
                .with_for_update()
            )
            assert locked_consultation is not None
            session_limit_seconds = settings.AUDIO_SESSION_MAX_MINUTES * 60
            if session_limit_seconds > 0 and locked_consultation.audio_segment_seconds + segment_seconds > session_limit_seconds:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "detail": "This recording session has reached its time limit. Please send what you have or continue by typing.",
                        "code": "session_limit_reached",
                        "errors": [],
                    },
                )
            locked_consultation.audio_segment_seconds += segment_seconds
            if session_id is not None and seq is not None:
                receipt = AudioSegmentReceipt(
                    consultation_id=consultation.id,
                    session_id=session_id,
                    seq=seq,
                    duration_seconds=segment_seconds,
                )
                db.add(receipt)
            db.commit()

        try:
            stt_result = await stt_provider.transcribe(
                wav_path,
                language_code=preferred_language,
            )
        except ProviderNotConfigured:
            logger.info(
                "stt_request status=not_configured language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "detail": "Speech recognition is not configured on this server.",
                    "code": "ai_not_configured",
                    "errors": [],
                },
            ) from None
        except ProviderAuthError:
            logger.warning(
                "stt_request status=auth_error language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "detail": "The server's AI credentials were rejected by the speech recognition provider.",
                    "code": "ai_credentials_rejected",
                    "errors": [],
                },
            ) from None
        except ProviderRateLimited:
            logger.warning(
                "stt_request status=rate_limited language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "detail": "The AI speech service is busy right now. Please wait a moment and try again.",
                    "code": "ai_rate_limited",
                    "errors": [],
                },
            ) from None
        except ProviderTimeout:
            logger.warning(
                "stt_request status=timeout language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail={
                    "detail": "Speech recognition timed out. Please try again.",
                    "code": "ai_timeout",
                    "errors": [],
                },
            ) from None
        except ProviderBadAudio:
            logger.info(
                "stt_request status=bad_audio language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": "The speech recognition provider could not process this audio.",
                    "code": "ai_bad_audio",
                    "errors": [],
                },
            ) from None
        except ProviderUnavailable:
            logger.warning(
                "stt_request status=unavailable language=%s duration_s=%.3f",
                preferred_language,
                audio_meta.duration_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "detail": "Speech recognition service is temporarily unavailable. Please try again.",
                    "code": "ai_unavailable",
                    "errors": [],
                },
            ) from None

    transcript_text = stt_result.transcript.strip()
    if receipt is not None:
        receipt.transcript = transcript_text
        db.commit()
    logger.info(
        "stt_request status=ok provider=%s model=%s request_id=%s language=%s duration_s=%.3f latency_ms=%d",
        stt_result.provider_name,
        stt_result.model,
        stt_result.request_id,
        stt_result.language_code or preferred_language,
        audio_meta.duration_seconds,
        stt_result.latency_ms,
    )

    return {
        "transcript": transcript_text,
        "empty": len(transcript_text) == 0,
        "language_code": stt_result.language_code or preferred_language,
        "provider": stt_result.provider_name,
        "model": stt_result.model,
        "request_id": stt_result.request_id,
        "duration_seconds": audio_meta.duration_seconds,
        "ai_generated": True,
        "seq": seq,
    }
