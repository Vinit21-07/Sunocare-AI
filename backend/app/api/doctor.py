import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.api.translate import get_translation_provider_dep
from app.core.rate_limit import reply_file_rate_limiter
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.doctor import (
    DoctorConsultationDetail,
    DoctorDashboardResponse,
    DoctorQuestionCreateRequest,
    DoctorQueueItem,
    DoctorReplyRequest,
    DoctorReviewRequest,
)
from app.schemas.intake import ConsultationFileMeta, DoctorQuestionItem
from app.services.doctor_dashboard_service import (
    ask_doctor_question,
    claim_consultation,
    get_doctor_consultation_detail,
    get_doctor_consultation_file,
    get_claimed_consultation_for_reply,
    get_doctor_dashboard,
    list_doctor_queue,
    reply_to_consultation,
    review_consultation,
)
from app.services.file_service import upload_reply_file
from app.providers.translate.base import TranslationProvider

router = APIRouter(prefix="/doctor", tags=["doctor"])


@router.get("/dashboard", response_model=DoctorDashboardResponse)
def doctor_dashboard(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorDashboardResponse:
    """Return privacy-scoped counts, review queue, recently reviewed, and 14-day activity."""
    return get_doctor_dashboard(db, current_user)


@router.get("/queue", response_model=list[DoctorQueueItem])
def doctor_queue(
    scope: Literal["open", "mine", "replied"] = Query(default="open"),
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> list[DoctorQueueItem]:
    """List consultations in the open queue, claimed by this doctor, or replied."""
    return list_doctor_queue(db, current_user, scope)


@router.get("/consultations/{consultation_id}", response_model=DoctorConsultationDetail)
def doctor_consultation_detail(
    consultation_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorConsultationDetail:
    """Return consultation details for an open or claimed consultation."""
    return get_doctor_consultation_detail(db, consultation_id, current_user)


@router.post("/consultations/{consultation_id}/claim", response_model=DoctorConsultationDetail)
def doctor_claim_consultation(
    consultation_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorConsultationDetail:
    """Atomically claim an open consultation (409 if already claimed)."""
    return claim_consultation(db, consultation_id, current_user)


@router.post("/consultations/{consultation_id}/review", response_model=DoctorConsultationDetail)
def doctor_review_consultation(
    consultation_id: uuid.UUID,
    payload: DoctorReviewRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorConsultationDetail:
    """Save doctor note and mark consultation as reviewed."""
    return review_consultation(db, consultation_id, current_user, payload.doctor_note)


@router.post("/consultations/{consultation_id}/reply", response_model=DoctorConsultationDetail)
async def doctor_reply_consultation(
    consultation_id: uuid.UUID,
    payload: DoctorReplyRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
    translator: TranslationProvider = Depends(get_translation_provider_dep),
) -> DoctorConsultationDetail:
    """Reply to a consultation and translate to the patient's language when configured."""
    return await reply_to_consultation(
        db,
        consultation_id,
        current_user,
        payload.text,
        advice_level=payload.advice_level,
        followup_text=payload.followup_text,
        text_language=payload.text_language,
        translated_text=payload.translated_text,
        translated_language=payload.translated_language,
        file_ids=payload.file_ids,
        translator=translator,
    )


@router.post(
    "/consultations/{consultation_id}/reply-files",
    response_model=ConsultationFileMeta,
    status_code=status.HTTP_201_CREATED,
)
async def doctor_upload_reply_file(
    consultation_id: uuid.UUID,
    file: UploadFile = File(...),
    kind: str = Form(...),
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> ConsultationFileMeta:
    """Upload a validated voice message or image for a consultation's doctor reply."""
    if not reply_file_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Reply upload limit reached. Please wait before uploading more files.",
        )
    consultation = get_claimed_consultation_for_reply(db, consultation_id, current_user)
    record = await upload_reply_file(db, consultation, file, kind)
    return ConsultationFileMeta.model_validate(record)


@router.post(
    "/consultations/{consultation_id}/questions",
    response_model=DoctorQuestionItem,
    status_code=status.HTTP_201_CREATED,
)
def doctor_ask_question(
    consultation_id: uuid.UUID,
    payload: DoctorQuestionCreateRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorQuestionItem:
    """Ask a follow-up question to the patient (max 5 per consultation)."""
    return ask_doctor_question(db, consultation_id, current_user, payload.text)


@router.get("/consultations/{consultation_id}/files/{file_id}")
def doctor_download_file(
    consultation_id: uuid.UUID,
    file_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> Response:
    """Serve an uploaded patient file to an authorized doctor with safe headers."""
    record = get_doctor_consultation_file(db, consultation_id, file_id, current_user)
    return Response(
        content=record.data,
        media_type=record.mime,
        headers={
            "Content-Disposition": f'inline; filename="{record.filename_safe}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
