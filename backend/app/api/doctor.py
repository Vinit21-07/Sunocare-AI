import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile, status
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

    DoctorQueuePage,
    DoctorReplyRequest,
    DoctorReviewRequest,
)
from app.schemas.intake import ConsultationFileMeta, DoctorQuestionItem
from app.services.idempotency_service import get_idempotent_response, save_idempotent_response
from app.services.doctor_dashboard_service import (
    approve_patient_facts,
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


@router.get("/queue", response_model=DoctorQueuePage)
def doctor_queue(
    scope: Literal["open", "mine", "replied"] = Query(default="open"),
    limit: int = Query(default=50, ge=1, le=100),
    cursor: str | None = Query(default=None, max_length=512),
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorQueuePage:
    """List a cursor-paginated slice of open or this doctor's claimed consultations."""
    items, next_cursor = list_doctor_queue(db, current_user, scope, limit=limit, cursor=cursor)
    return DoctorQueuePage(items=items, next_cursor=next_cursor)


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


@router.post("/consultations/{consultation_id}/facts/approve", response_model=DoctorConsultationDetail)
def doctor_approve_patient_facts(
    consultation_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorConsultationDetail:
    """Record that the claiming doctor approved the patient-confirmed cited facts."""
    return approve_patient_facts(db, consultation_id, current_user)


@router.post("/consultations/{consultation_id}/reply", response_model=DoctorConsultationDetail)
async def doctor_reply_consultation(
    consultation_id: uuid.UUID,
    payload: DoctorReplyRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
    translator: TranslationProvider = Depends(get_translation_provider_dep),
) -> DoctorConsultationDetail:
    """Reply to a consultation and translate to the patient's language when configured (idempotent when keyed)."""
    payload_dict = payload.model_dump(mode="json")
    scope = f"doctor_reply:{consultation_id}"
    cached = get_idempotent_response(
        db,
        scope=scope,
        actor_id=current_user.id,
        idempotency_key=idempotency_key,
        payload=payload_dict,
    )
    if cached is not None:
        return DoctorConsultationDetail.model_validate(cached)

    result = await reply_to_consultation(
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
    save_idempotent_response(
        db,
        scope=scope,
        actor_id=current_user.id,
        idempotency_key=idempotency_key,
        payload=payload_dict,
        status_code=status.HTTP_200_OK,
        response_body=result.model_dump(mode="json"),
    )
    return result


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
