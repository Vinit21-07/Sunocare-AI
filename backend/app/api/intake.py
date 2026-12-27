import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.api.translate import get_translation_provider_dep
from app.core.languages import has_translation
from app.core.rate_limit import file_upload_rate_limiter
from app.db.session import get_db
from app.models.user import User, UserRole
from app.providers.translate.base import TranslationProvider, TranslationProviderError
from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from app.schemas.intake import (
    FIXED_REPLY_NOTICE,
    ConsultationFileMeta,
    DoctorQuestionItem,
    IntakeConsultationResponse,
    IntakeDraftRequest,
    IntakeStatusResponse,
    PatientReplyResponse,
    QuestionAnswerRequest,
)
from app.schemas.intake_details import IntakeDetailsPatchRequest
from app.services.file_service import delete_consultation_file, upload_consultation_file, upload_patient_voice
from app.services.fact_extraction_service import extract_patient_facts, translation_safety_warnings
from app.services.idempotency_service import get_idempotent_response, save_idempotent_response
from app.services.intake_service import (
    answer_doctor_question,
    get_latest_intake_status,
    get_or_create_open_draft,
    list_patient_files,
    list_patient_questions,
    merge_intake_details,
    submit_intake_draft,
    upsert_intake_draft,
)

router = APIRouter(prefix="/intake", tags=["intake"])


@router.post("/draft", response_model=IntakeConsultationResponse)
def save_intake_draft(
    payload: IntakeDraftRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeConsultationResponse:
    """Create or update the guest patient's open consultation draft."""
    draft = upsert_intake_draft(db, current_user, payload)
    response = IntakeConsultationResponse.model_validate(draft)
    response.translation_warnings = translation_safety_warnings(draft.transcript_original or "", draft.translation_en)
    return response


@router.put("/details", response_model=IntakeConsultationResponse)
def patch_intake_details(
    payload: IntakeDetailsPatchRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeConsultationResponse:
    """Merge one or more clinical intake sections into the open draft."""
    draft = merge_intake_details(db, current_user, payload)
    response = IntakeConsultationResponse.model_validate(draft)
    response.translation_warnings = translation_safety_warnings(draft.transcript_original or "", draft.translation_en)
    return response


@router.post("/files", response_model=ConsultationFileMeta, status_code=status.HTTP_201_CREATED)
async def upload_intake_file(
    file: UploadFile = File(...),
    kind: str = Form(...),
    doc_date_text: str | None = Form(default=None),
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> ConsultationFileMeta:
    """Upload and sanitize a report or photo into PostgreSQL for the open draft."""
    if not file_upload_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Upload limit reached. Please wait before uploading more files.",
        )
    draft = get_or_create_open_draft(db, current_user)
    record = await upload_consultation_file(db, current_user, draft, file, kind, doc_date_text)
    return ConsultationFileMeta.model_validate(record)


@router.post("/audio", response_model=ConsultationFileMeta, status_code=status.HTTP_201_CREATED)
async def upload_consented_patient_audio(
    audio: UploadFile = File(...),
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> ConsultationFileMeta:
    """Store the full patient recording only when the patient explicitly consented."""
    if not file_upload_rate_limiter.allow(str(current_user.id)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Upload limit reached. Please wait before uploading more files.",
        )
    draft = get_or_create_open_draft(db, current_user)
    record = await upload_patient_voice(db, current_user, draft, audio)
    return ConsultationFileMeta.model_validate(record)


@router.get("/files", response_model=list[ConsultationFileMeta])
def get_intake_files(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> list[ConsultationFileMeta]:
    """List files attached to the patient's open draft."""
    return [ConsultationFileMeta.model_validate(f) for f in list_patient_files(db, current_user)]


@router.delete("/files/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_intake_file(
    file_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> None:
    """Remove an uploaded file from the patient's open draft."""
    delete_consultation_file(db, current_user, file_id)


@router.post("/facts/extract", response_model=IntakeConsultationResponse)
async def extract_intake_facts(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeConsultationResponse:
    """Extract source-cited facts from the patient's own original transcript; failure is non-blocking."""
    draft = get_or_create_open_draft(db, current_user)
    original = draft.transcript_original or ""
    draft.extracted_facts = await extract_patient_facts(original)
    draft.patient_facts_confirmed_at = None
    draft.doctor_facts_approved_at = None
    db.commit()
    db.refresh(draft)
    response = IntakeConsultationResponse.model_validate(draft)
    response.translation_warnings = translation_safety_warnings(draft.transcript_original or "", draft.translation_en)
    return response


@router.post("/facts/confirm", response_model=IntakeConsultationResponse)
def confirm_intake_facts(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeConsultationResponse:
    """Record explicit patient confirmation on their own open draft."""
    draft = get_or_create_open_draft(db, current_user)
    if draft.extracted_facts is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Extracted facts are not available to confirm.")
    draft.patient_facts_confirmed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(draft)
    response = IntakeConsultationResponse.model_validate(draft)
    response.translation_warnings = translation_safety_warnings(draft.transcript_original or "", draft.translation_en)
    return response


@router.post("/submit", response_model=IntakeConsultationResponse)
def submit_intake(
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeConsultationResponse:
    """Submit the patient's open consultation draft to the doctor queue (idempotent when keyed)."""
    cached = get_idempotent_response(
        db,
        scope="intake_submit",
        actor_id=current_user.id,
        idempotency_key=idempotency_key,
        payload={"action": "submit"},
    )
    if cached is not None:
        return IntakeConsultationResponse.model_validate(cached)

    submitted = submit_intake_draft(db, current_user)
    response = IntakeConsultationResponse.model_validate(submitted)
    response.translation_warnings = translation_safety_warnings(submitted.transcript_original or "", submitted.translation_en)
    save_idempotent_response(
        db,
        scope="intake_submit",
        actor_id=current_user.id,
        idempotency_key=idempotency_key,
        payload={"action": "submit"},
        status_code=status.HTTP_200_OK,
        response_body=response.model_dump(mode="json"),
    )
    return response


@router.get("/status", response_model=IntakeStatusResponse)
def intake_status(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> IntakeStatusResponse:
    """Return the signed-in patient's consultation status, questions, and any doctor reply."""
    latest = get_latest_intake_status(db, current_user)
    if latest is None:
        return IntakeStatusResponse(
            id=None,
            status=None,
            access_code=current_user.access_code,
            patient_language=None,
            submitted_at=None,
            claimed_at=None,
            doctor_advice_level=None,
            doctor_followup_text=None,
            doctor_reply_text=None,
            doctor_reply_translated=None,
            doctor_reply_lang=None,
            doctor_reply_notice=FIXED_REPLY_NOTICE,
            replied_at=None,
            questions=[],
        )
    questions = [
        DoctorQuestionItem.model_validate(q)
        for q in list_patient_questions(db, current_user, latest.id)
    ]
    return IntakeStatusResponse(
        id=latest.id,
        status=latest.status,
        access_code=latest.access_code or current_user.access_code,
        patient_language=latest.patient_language,
        submitted_at=latest.submitted_at,
        claimed_at=latest.claimed_at,
        doctor_advice_level=latest.doctor_advice_level,
        doctor_followup_text=latest.doctor_followup_text,
        doctor_reply_text=latest.doctor_reply_text,
        doctor_reply_translated=latest.doctor_reply_translated,
        doctor_reply_lang=latest.doctor_reply_lang,
        doctor_reply_notice=FIXED_REPLY_NOTICE,
        replied_at=latest.replied_at,
        reply_unseen=(latest.status == ConsultationStatus.REPLIED and latest.patient_reply_seen_at is None),
        questions=questions,
    )


@router.get("/reply", response_model=PatientReplyResponse)
async def get_patient_reply(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
    translator: TranslationProvider = Depends(get_translation_provider_dep),
) -> PatientReplyResponse:
    """Return the latest doctor's reply and sanitized reply-file metadata for this patient."""
    consultation = db.scalar(
        select(Consultation)
        .where(
            Consultation.patient_id == current_user.id,
            Consultation.status == ConsultationStatus.REPLIED,
        )
        .order_by(Consultation.replied_at.desc().nulls_last(), Consultation.created_at.desc())
        .limit(1)
    )
    if consultation is None:
        return PatientReplyResponse()

    source_language = consultation.doctor_reply_source_lang or "en-IN"
    target_language = consultation.patient_language or "en-IN"
    if consultation.patient_reply_seen_at is None:
        consultation.patient_reply_seen_at = datetime.now(timezone.utc)
        db.commit()
    translation_failed = False
    if (
        consultation.doctor_reply_text
        and source_language != target_language
        and consultation.doctor_reply_lang != target_language
    ):
        try:
            if not has_translation(source_language) or not has_translation(target_language):
                raise ValueError("Unsupported translation language")
            result = await translator.translate(consultation.doctor_reply_text, source_language, target_language)
            consultation.doctor_reply_translated = result.translated_text
            consultation.doctor_reply_lang = target_language
            db.add(consultation)
            db.commit()
        except (TranslationProviderError, ValueError, RuntimeError):
            translation_failed = True
    files = db.scalars(
        select(ConsultationFile)
        .where(
            ConsultationFile.consultation_id == consultation.id,
            ConsultationFile.kind.in_(("rx_voice", "rx_image")),
        )
        .order_by(ConsultationFile.created_at.asc())
    ).all()
    return PatientReplyResponse(
        text=consultation.doctor_reply_text,
        text_language=consultation.doctor_reply_source_lang,
        translated_text=consultation.doctor_reply_translated,
        translated_language=consultation.doctor_reply_lang,
        translation_failed=translation_failed or bool(consultation.doctor_reply_text and source_language != target_language and consultation.doctor_reply_lang != target_language),
        advice_level=consultation.doctor_advice_level,
        followup_text=consultation.doctor_followup_text,
        replied_at=consultation.replied_at,
        files=[ConsultationFileMeta.model_validate(record) for record in files],
    )


@router.get("/reply-files/{file_id}")
def get_patient_reply_file(
    file_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> Response:
    """Stream a reply file only when it belongs to this patient's replied consultation."""
    record = db.scalar(
        select(ConsultationFile)
        .join(Consultation, ConsultationFile.consultation_id == Consultation.id)
        .where(
            ConsultationFile.id == file_id,
            Consultation.patient_id == current_user.id,
            Consultation.status == ConsultationStatus.REPLIED,
            ConsultationFile.kind.in_(("rx_voice", "rx_image")),
        )
    )
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reply file not found.")
    return Response(
        content=record.data,
        media_type=record.mime,
        headers={
            "Content-Disposition": f'inline; filename="{record.filename_safe}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.get("/questions", response_model=list[DoctorQuestionItem])
def get_my_questions(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> list[DoctorQuestionItem]:
    """List follow-up questions asked by the doctor on the latest consultation."""
    latest = get_latest_intake_status(db, current_user)
    if latest is None:
        return []
    return [
        DoctorQuestionItem.model_validate(q)
        for q in list_patient_questions(db, current_user, latest.id)
    ]


@router.post("/questions/{question_id}/answer", response_model=DoctorQuestionItem)
def answer_question(
    question_id: uuid.UUID,
    payload: QuestionAnswerRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> DoctorQuestionItem:
    """Save the patient's answer to a doctor follow-up question."""
    q = answer_doctor_question(db, current_user, question_id, payload.text)
    return DoctorQuestionItem.model_validate(q)


@router.post("/consent")
def record_versioned_consent(
    consent_version: str = "v1.0",
    scope: str = "intake",
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Record explicit versioned patient consent."""
    from app.models.security_audit import ConsentRecord
    from app.services.audit_service import log_audit_event

    draft = get_or_create_open_draft(db, current_user)
    now = datetime.now(timezone.utc)
    record = ConsentRecord(
        user_id=current_user.id,
        consultation_id=draft.id,
        consent_version=consent_version[:32],
        scope=scope[:32],
        accepted_at=now,
    )
    draft.consent_at = now
    db.add(record)
    db.commit()
    db.refresh(record)
    log_audit_event(
        db,
        action="consent_accepted",
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        resource_type="consent",
        resource_id=str(record.id),
        metadata={"consent_version": record.consent_version, "scope": record.scope},
    )
    return {
        "id": str(record.id),
        "consent_version": record.consent_version,
        "scope": record.scope,
        "accepted_at": record.accepted_at.isoformat(),
    }


@router.post("/consent/withdraw")
def withdraw_consent(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Withdraw active consent records for this patient and clear open draft consent_at."""
    from app.models.security_audit import ConsentRecord
    from app.services.audit_service import log_audit_event

    now = datetime.now(timezone.utc)
    records = list(
        db.scalars(
            select(ConsentRecord).where(
                ConsentRecord.user_id == current_user.id,
                ConsentRecord.withdrawn_at.is_(None),
            )
        ).all()
    )
    for rec in records:
        rec.withdrawn_at = now
    drafts = list(
        db.scalars(
            select(Consultation).where(
                Consultation.patient_id == current_user.id,
                Consultation.status == ConsultationStatus.DRAFT,
            )
        ).all()
    )
    for d in drafts:
        d.consent_at = None
    db.commit()
    log_audit_event(
        db,
        action="consent_withdrawn",
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        resource_type="consent",
        metadata={"withdrawn_count": len(records)},
    )
    return {"withdrawn_count": len(records), "withdrawn_at": now.isoformat()}


@router.get("/export")
def export_patient_data(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Export all data belonging to the current patient (JSON, no other users' data)."""
    from app.models.security_audit import ConsentRecord
    from app.services.audit_service import log_audit_event

    consultations = list(
        db.scalars(
            select(Consultation).where(Consultation.patient_id == current_user.id)
        ).all()
    )
    consents = list(
        db.scalars(
            select(ConsentRecord).where(ConsentRecord.user_id == current_user.id)
        ).all()
    )
    log_audit_event(
        db,
        action="patient_data_exported",
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        resource_type="user",
        resource_id=str(current_user.id),
    )
    return {
        "user": {
            "id": str(current_user.id),
            "full_name": current_user.full_name,
            "is_guest": current_user.is_guest,
            "access_code": current_user.access_code,
            "created_at": current_user.created_at.isoformat(),
        },
        "consultations": [
            {
                "id": str(c.id),
                "status": c.status.value,
                "patient_language": c.patient_language,
                "transcript_original": c.transcript_original,
                "transcript_edited": c.transcript_edited,
                "translation_en": c.translation_en,
                "symptoms": c.symptoms,
                "body_areas": c.body_areas,
                "intake_details": c.intake_details,
                "doctor_reply_text": c.doctor_reply_text,
                "doctor_reply_translated": c.doctor_reply_translated,
                "submitted_at": c.submitted_at.isoformat() if c.submitted_at else None,
            }
            for c in consultations
        ],
        "consents": [
            {
                "id": str(rec.id),
                "consent_version": rec.consent_version,
                "scope": rec.scope,
                "accepted_at": rec.accepted_at.isoformat(),
                "withdrawn_at": rec.withdrawn_at.isoformat() if rec.withdrawn_at else None,
            }
            for rec in consents
        ],
    }


@router.delete("/data")
def delete_patient_data(
    response: Response,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Delete the current patient account and cascade-delete all consultations, files, and consents."""
    from app.core.config import get_settings
    from app.services.audit_service import log_audit_event

    actor_id = current_user.id
    role_val = current_user.role.value
    db.delete(current_user)
    db.commit()
    settings = get_settings()
    response.delete_cookie(
        key=settings.COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    log_audit_event(
        db,
        action="patient_data_deleted",
        actor_id=actor_id,
        actor_role=role_val,
        resource_type="user",
        resource_id=str(actor_id),
    )
    return {"detail": "Your data has been deleted."}
