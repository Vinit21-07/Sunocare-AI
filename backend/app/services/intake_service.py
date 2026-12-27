from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.languages import is_selectable
from app.models.consultation import Consultation, ConsultationStatus
from app.models.patient_profile import PatientProfile
from app.models.user import User
from app.schemas.intake import IntakeDraftRequest


def _get_open_draft(db: Session, patient_id) -> Consultation | None:
    return db.scalar(
        select(Consultation)
        .where(
            Consultation.patient_id == patient_id,
            Consultation.status == ConsultationStatus.DRAFT,
        )
        .order_by(Consultation.created_at.desc())
        .limit(1)
    )


def upsert_intake_draft(
    db: Session,
    patient: User,
    payload: IntakeDraftRequest,
) -> Consultation:
    """Create or update the guest patient's single open draft consultation."""
    # Lock the owning patient row too: this serializes the no-draft-yet case,
    # where SELECT FOR UPDATE on the absent draft cannot protect concurrent inserts.
    db.scalar(select(User.id).where(User.id == patient.id).with_for_update())
    draft = db.scalar(
        select(Consultation)
        .where(Consultation.patient_id == patient.id, Consultation.status == ConsultationStatus.DRAFT)
        .with_for_update()
    )
    now = datetime.now(UTC)

    if draft is None:
        draft = Consultation(
            patient_id=patient.id,
            status=ConsultationStatus.DRAFT,
            access_code=patient.access_code,
        )
        db.add(draft)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The consultation draft changed. Please retry.",
            ) from None

    if payload.patient_language is not None:
        lang = payload.patient_language.strip()
        if lang and is_selectable(lang):
            draft.patient_language = lang
            profile = db.scalar(
                select(PatientProfile).where(PatientProfile.user_id == patient.id)
            )
            if profile is not None:
                profile.preferred_language = lang

    if payload.helper_role is not None:
        draft.helper_role = payload.helper_role

    if payload.consent_accepted is True and draft.consent_at is None:
        draft.consent_at = now

    if payload.transcript_original is not None and payload.transcript_original != draft.transcript_original:
        draft.transcript_original = payload.transcript_original
        draft.translation_en = None
        draft.translation_provider = None
        draft.extracted_facts = None
        draft.patient_facts_confirmed_at = None
        draft.doctor_facts_approved_at = None
    if payload.transcript_edited is not None:
        draft.transcript_edited = payload.transcript_edited
    if payload.translation_en is not None:
        draft.translation_en = payload.translation_en
    if payload.translation_provider is not None:
        draft.translation_provider = payload.translation_provider
    if payload.symptoms is not None:
        draft.symptoms = payload.symptoms
    if payload.body_areas is not None:
        draft.body_areas = payload.body_areas
    if payload.duration_text is not None:
        draft.duration_text = payload.duration_text.strip() or None
    if payload.severity is not None:
        draft.severity = payload.severity
    if payload.allergies_text is not None:
        draft.allergies_text = payload.allergies_text.strip() or None
    if payload.medicines_text is not None:
        draft.medicines_text = payload.medicines_text.strip() or None
    if payload.voice_listen_consent is not None:
        draft.voice_listen_consent = bool(payload.voice_listen_consent)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = _get_open_draft(db, patient.id)
        if existing is None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="The consultation draft changed. Please retry.") from None
        return existing
    db.refresh(draft)
    return draft


def submit_intake_draft(db: Session, patient: User) -> Consultation:
    """Validate and submit the patient's open draft consultation."""
    db.scalar(select(User.id).where(User.id == patient.id).with_for_update())
    draft = db.scalar(
        select(Consultation)
        .where(
            Consultation.patient_id == patient.id,
            Consultation.status == ConsultationStatus.DRAFT,
        )
        .with_for_update()
    )
    if draft is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No open consultation draft found.",
        )

    if draft.consent_at is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Consent is required before submitting.",
                "errors": [{"field": "consent", "message": "Please accept the consent notice."}],
            },
        )

    has_transcript = bool(
        (draft.transcript_edited and draft.transcript_edited.strip())
        or (draft.transcript_original and draft.transcript_original.strip())
    )
    has_symptoms = bool(draft.symptoms and len(draft.symptoms) > 0)
    has_body_areas = bool(draft.body_areas and len(draft.body_areas) > 0)

    if not (has_transcript or has_symptoms or has_body_areas):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Please describe your symptoms or select at least one symptom or body area before submitting.",
                "errors": [
                    {
                        "field": "symptoms",
                        "message": "Provide a description or select at least one symptom or body area.",
                    }
                ],
            },
        )

    draft.status = ConsultationStatus.SUBMITTED
    draft.submitted_at = datetime.now(UTC)
    if not draft.access_code:
        draft.access_code = patient.access_code

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The consultation could not be submitted because the draft changed. Please retry.",
        ) from None
    db.refresh(draft)
    return draft


def get_latest_intake_status(db: Session, patient: User) -> Consultation | None:
    """Return the patient's latest submitted/reviewed/replied consultation (or draft if none submitted)."""
    submitted_or_later = db.scalar(
        select(Consultation)
        .where(
            Consultation.patient_id == patient.id,
            Consultation.status != ConsultationStatus.DRAFT,
        )
        .order_by(Consultation.submitted_at.desc().nulls_last(), Consultation.created_at.desc())
        .limit(1)
    )
    if submitted_or_later is not None:
        return submitted_or_later
    return _get_open_draft(db, patient.id)


def get_or_create_open_draft(db: Session, patient: User) -> Consultation:
    """Return the patient's open draft consultation, creating one if none exists."""
    db.scalar(select(User.id).where(User.id == patient.id).with_for_update())
    draft = _get_open_draft(db, patient.id)
    if draft is None:
        draft = Consultation(
            patient_id=patient.id,
            status=ConsultationStatus.DRAFT,
            access_code=patient.access_code,
        )
        db.add(draft)
        try:
            db.commit()
            db.refresh(draft)
        except IntegrityError:
            db.rollback()
            draft = _get_open_draft(db, patient.id)
            if draft is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="The consultation draft changed. Please retry.",
                ) from None
    return draft


def merge_intake_details(db: Session, patient: User, payload) -> Consultation:
    """Merge one or more clinical intake sections into consultation.intake_details."""
    draft = get_or_create_open_draft(db, patient)
    details: dict = dict(draft.intake_details or {"schema_version": 1})
    details["schema_version"] = 1

    patch_data = payload.model_dump(exclude_none=True)
    for section_key, section_val in patch_data.items():
        if section_key == "about_you":
            # Store callback phone & consent in dedicated columns, never inside JSONB
            phone = section_val.pop("callback_phone", None)
            consent = section_val.pop("callback_consent", None)
            if consent is not None:
                draft.callback_consent = bool(consent)
            if phone is not None:
                draft.callback_phone = phone
            elif consent is False:
                draft.callback_phone = None
        details[section_key] = section_val

    draft.intake_details = details
    db.commit()
    db.refresh(draft)
    return draft


def list_patient_files(db: Session, patient: User):
    """Return metadata for files attached to the patient's open draft."""
    from app.models.consultation_file import ConsultationFile

    draft = _get_open_draft(db, patient.id)
    if draft is None:
        return []
    return list(
        db.scalars(
            select(ConsultationFile)
            .where(ConsultationFile.consultation_id == draft.id)
            .order_by(ConsultationFile.created_at.asc())
        ).all()
    )


def list_patient_questions(db: Session, patient: User, consultation_id):
    """List doctor follow-up questions for a patient's consultation."""
    from app.models.doctor_question import DoctorQuestion

    return list(
        db.scalars(
            select(DoctorQuestion)
            .where(DoctorQuestion.consultation_id == consultation_id)
            .order_by(DoctorQuestion.asked_at.asc())
        ).all()
    )


def answer_doctor_question(db: Session, patient: User, question_id, answer_text: str):
    """Save the patient's answer to a doctor follow-up question."""
    from app.models.doctor_question import DoctorQuestion

    question = db.scalar(
        select(DoctorQuestion)
        .join(Consultation, DoctorQuestion.consultation_id == Consultation.id)
        .where(
            DoctorQuestion.id == question_id,
            Consultation.patient_id == patient.id,
        )
    )
    if question is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question not found.",
        )

    question.answer_text = answer_text.strip()
    question.answered_at = datetime.now(UTC)
    db.commit()
    db.refresh(question)
    return question
