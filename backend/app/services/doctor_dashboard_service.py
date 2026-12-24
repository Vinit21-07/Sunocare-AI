import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from app.models.doctor_question import DoctorQuestion
from app.models.user import User
from app.schemas.doctor import (
    DoctorActivityPoint,
    DoctorConsultationDetail,
    DoctorDashboardCounts,
    DoctorDashboardResponse,
    DoctorQueueItem,
    DoctorUserSummary,
)
from app.schemas.intake import FIXED_REPLY_NOTICE, ConsultationFileMeta, DoctorQuestionItem


def get_doctor_dashboard(db: Session, doctor: User) -> DoctorDashboardResponse:
    """Build privacy-scoped dashboard counts, queues, and 14-day UTC activity for a doctor."""
    non_draft_statuses = (
        ConsultationStatus.SUBMITTED,
        ConsultationStatus.REVIEWED,
        ConsultationStatus.REPLIED,
    )

    open_count = int(
        db.scalar(
            select(func.count(Consultation.id)).where(
                Consultation.status == ConsultationStatus.SUBMITTED,
                Consultation.doctor_id.is_(None),
            )
        )
        or 0
    )

    status_rows = db.execute(
        select(Consultation.status, func.count(Consultation.id))
        .where(
            Consultation.doctor_id == doctor.id,
            Consultation.status.in_(non_draft_statuses),
        )
        .group_by(Consultation.status)
    ).all()

    status_counts: dict[ConsultationStatus, int] = {
        ConsultationStatus.SUBMITTED: 0,
        ConsultationStatus.REVIEWED: 0,
        ConsultationStatus.REPLIED: 0,
    }
    for status_val, count_val in status_rows:
        status_counts[status_val] = int(count_val)

    distinct_patients = db.scalar(
        select(func.count(func.distinct(Consultation.patient_id))).where(
            Consultation.doctor_id == doctor.id,
            Consultation.status.in_(non_draft_statuses),
        )
    )

    queue_rows = db.execute(
        select(
            Consultation.id,
            User.full_name,
            Consultation.patient_language,
            Consultation.symptoms,
            Consultation.status,
            Consultation.submitted_at,
        )
        .join(User, Consultation.patient_id == User.id)
        .where(
            Consultation.doctor_id == doctor.id,
            Consultation.status == ConsultationStatus.SUBMITTED,
        )
        .order_by(
            Consultation.submitted_at.asc().nulls_last(),
            Consultation.created_at.asc(),
        )
        .limit(10)
    ).all()

    recent_reviewed_rows = db.execute(
        select(
            Consultation.id,
            User.full_name,
            Consultation.patient_language,
            Consultation.symptoms,
            Consultation.status,
            Consultation.submitted_at,
        )
        .join(User, Consultation.patient_id == User.id)
        .where(
            Consultation.doctor_id == doctor.id,
            Consultation.status.in_((ConsultationStatus.REVIEWED, ConsultationStatus.REPLIED)),
        )
        .order_by(
            Consultation.updated_at.desc(),
            Consultation.submitted_at.desc().nulls_last(),
        )
        .limit(5)
    ).all()

    today_utc = datetime.now(timezone.utc).date()
    start_date = today_utc - timedelta(days=13)
    start_dt = datetime(start_date.year, start_date.month, start_date.day, tzinfo=timezone.utc)

    activity_timestamps = db.scalars(
        select(Consultation.submitted_at).where(
            Consultation.doctor_id == doctor.id,
            Consultation.status.in_(non_draft_statuses),
            Consultation.submitted_at.is_not(None),
            Consultation.submitted_at >= start_dt,
        )
    ).all()

    counts_by_date: dict[str, int] = {
        (start_date + timedelta(days=offset)).isoformat(): 0 for offset in range(14)
    }
    for ts in activity_timestamps:
        if ts is None:
            continue
        day_key = ts.astimezone(timezone.utc).date().isoformat()
        if day_key in counts_by_date:
            counts_by_date[day_key] += 1

    activity = [
        DoctorActivityPoint(date=day_str, submitted_count=count)
        for day_str, count in counts_by_date.items()
    ]

    mine_count = (
        status_counts[ConsultationStatus.SUBMITTED]
        + status_counts[ConsultationStatus.REVIEWED]
    )

    return DoctorDashboardResponse(
        user=DoctorUserSummary(full_name=doctor.full_name),
        counts=DoctorDashboardCounts(
            open=open_count,
            mine=mine_count,
            awaiting_review=status_counts[ConsultationStatus.SUBMITTED],
            reviewed=status_counts[ConsultationStatus.REVIEWED],
            replied=status_counts[ConsultationStatus.REPLIED],
            patients=int(distinct_patients or 0),
        ),
        queue=[
            DoctorQueueItem(
                id=row.id,
                patient_name=row.full_name,
                patient_language=row.patient_language,
                symptoms=row.symptoms,
                status=row.status,
                submitted_at=row.submitted_at,
            )
            for row in queue_rows
        ],
        recent_reviewed=[
            DoctorQueueItem(
                id=row.id,
                patient_name=row.full_name,
                patient_language=row.patient_language,
                symptoms=row.symptoms,
                status=row.status,
                submitted_at=row.submitted_at,
            )
            for row in recent_reviewed_rows
        ],
        activity=activity,
    )


def list_doctor_queue(db: Session, doctor: User, scope: str) -> list[DoctorQueueItem]:
    """List consultations for the doctor queue: open (unclaimed submitted), mine, or replied."""
    stmt = (
        select(
            Consultation.id,
            User.full_name,
            Consultation.patient_language,
            Consultation.symptoms,
            Consultation.status,
            Consultation.submitted_at,
        )
        .join(User, Consultation.patient_id == User.id)
    )

    if scope == "open":
        stmt = stmt.where(
            Consultation.status == ConsultationStatus.SUBMITTED,
            Consultation.doctor_id.is_(None),
        ).order_by(Consultation.submitted_at.asc().nulls_last(), Consultation.created_at.asc())
    elif scope == "replied":
        stmt = stmt.where(
            Consultation.doctor_id == doctor.id,
            Consultation.status == ConsultationStatus.REPLIED,
        ).order_by(Consultation.replied_at.desc().nulls_last())
    else:
        # mine: claimed by this doctor and not yet replied (submitted or reviewed)
        stmt = stmt.where(
            Consultation.doctor_id == doctor.id,
            Consultation.status.in_((ConsultationStatus.SUBMITTED, ConsultationStatus.REVIEWED)),
        ).order_by(Consultation.submitted_at.asc().nulls_last(), Consultation.created_at.asc())

    rows = db.execute(stmt.limit(50)).all()
    return [
        DoctorQueueItem(
            id=row.id,
            patient_name=row.full_name,
            patient_language=row.patient_language,
            symptoms=row.symptoms,
            status=row.status,
            submitted_at=row.submitted_at,
        )
        for row in rows
    ]


def _get_accessible_consultation(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
) -> Consultation:
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
    if consultation is None or consultation.status == ConsultationStatus.DRAFT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")

    is_open = consultation.status == ConsultationStatus.SUBMITTED and consultation.doctor_id is None
    is_mine = consultation.doctor_id == doctor.id
    if not (is_open or is_mine):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    return consultation


def _serialize_doctor_detail(
    db: Session,
    consultation: Consultation,
    doctor: User,
) -> DoctorConsultationDetail:
    """Build DoctorConsultationDetail, hiding callback_phone until claimed by this doctor."""
    files = list(
        db.scalars(
            select(ConsultationFile)
            .where(ConsultationFile.consultation_id == consultation.id)
            .order_by(ConsultationFile.created_at.asc())
        ).all()
    )
    questions = list(
        db.scalars(
            select(DoctorQuestion)
            .where(DoctorQuestion.consultation_id == consultation.id)
            .order_by(DoctorQuestion.asked_at.asc())
        ).all()
    )
    is_claimed_by_me = consultation.doctor_id == doctor.id
    return DoctorConsultationDetail(
        id=consultation.id,
        doctor_id=consultation.doctor_id,
        status=consultation.status,
        patient_language=consultation.patient_language,
        helper_role=consultation.helper_role,
        transcript_original=consultation.transcript_original,
        transcript_edited=consultation.transcript_edited,
        translation_en=consultation.translation_en,
        translation_provider=consultation.translation_provider,
        symptoms=consultation.symptoms,
        body_areas=consultation.body_areas,
        duration_text=consultation.duration_text,
        severity=consultation.severity,
        allergies_text=consultation.allergies_text,
        medicines_text=consultation.medicines_text,
        consent_at=consultation.consent_at,
        submitted_at=consultation.submitted_at,
        claimed_at=consultation.claimed_at,
        intake_details=consultation.intake_details,
        callback_consent=consultation.callback_consent,
        callback_phone=consultation.callback_phone if (is_claimed_by_me and consultation.callback_consent) else None,
        doctor_note=consultation.doctor_note,
        doctor_advice_level=consultation.doctor_advice_level,
        doctor_followup_text=consultation.doctor_followup_text,
        doctor_reply_text=consultation.doctor_reply_text,
        doctor_reply_translated=consultation.doctor_reply_translated,
        doctor_reply_lang=consultation.doctor_reply_lang,
        doctor_reply_source_lang=consultation.doctor_reply_source_lang,
        doctor_reply_notice=FIXED_REPLY_NOTICE,
        doctor_attested_at=consultation.doctor_attested_at,
        voice_listen_consent=consultation.voice_listen_consent,
        replied_at=consultation.replied_at,
        files=[ConsultationFileMeta.model_validate(f) for f in files],
        questions=[DoctorQuestionItem.model_validate(q) for q in questions],
    )


def get_doctor_consultation_detail(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
) -> DoctorConsultationDetail:
    """Return full consultation detail if open or claimed by this doctor (never drafts/email/code)."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    return _serialize_doctor_detail(db, consultation, doctor)


def claim_consultation(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
) -> DoctorConsultationDetail:
    """Atomically claim an open submitted consultation; returns 409 if already claimed."""
    now = datetime.now(timezone.utc)
    result = db.execute(
        update(Consultation)
        .where(
            Consultation.id == consultation_id,
            Consultation.status == ConsultationStatus.SUBMITTED,
            Consultation.doctor_id.is_(None),
        )
        .values(doctor_id=doctor.id, claimed_at=now)
        .returning(Consultation.id)
    )
    claimed_id = result.scalar_one_or_none()
    if claimed_id is None:
        existing = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
        if existing is None or existing.status == ConsultationStatus.DRAFT:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Consultation has already been claimed.",
        )

    db.commit()
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
    assert consultation is not None
    return _serialize_doctor_detail(db, consultation, doctor)


def review_consultation(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
    doctor_note: str,
) -> DoctorConsultationDetail:
    """Save doctor_note and mark consultation as reviewed (claims if open)."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id is None:
        consultation.doctor_id = doctor.id
        consultation.claimed_at = datetime.now(timezone.utc)

    consultation.doctor_note = doctor_note.strip() or None
    consultation.status = ConsultationStatus.REVIEWED
    db.commit()
    db.refresh(consultation)
    return _serialize_doctor_detail(db, consultation, doctor)


async def reply_to_consultation(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
    reply_text: str,
    *,
    advice_level: str = "not_selected",
    followup_text: str | None = None,
    text_language: str | None = None,
    translated_text: str | None = None,
    translated_language: str | None = None,
    file_ids: list[uuid.UUID] | None = None,
) -> DoctorConsultationDetail:
    """Store the doctor's attested reply and optional doctor-approved translation/files."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation before replying.")

    allowed_file_ids = file_ids or []
    if allowed_file_ids:
        attached = list(
            db.scalars(
                select(ConsultationFile).where(
                    ConsultationFile.id.in_(allowed_file_ids),
                    ConsultationFile.consultation_id == consultation.id,
                    ConsultationFile.kind.in_(("rx_voice", "rx_image")),
                )
            ).all()
        )
        if {item.id for item in attached} != set(allowed_file_ids):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="One or more reply files are invalid.")

    now = datetime.now(timezone.utc)
    consultation.doctor_reply_text = reply_text.strip()
    consultation.doctor_reply_source_lang = text_language or doctor.speaking_language or "en-IN"
    consultation.doctor_advice_level = advice_level
    consultation.doctor_followup_text = followup_text
    consultation.doctor_attested_at = now
    consultation.patient_reply_seen_at = None
    consultation.replied_at = now
    consultation.status = ConsultationStatus.REPLIED

    if translated_text and translated_language:
        if translated_language != consultation.patient_language:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Translation language must match the patient's selected language.",
            )
        consultation.doctor_reply_translated = translated_text.strip()
        consultation.doctor_reply_lang = translated_language
    else:
        consultation.doctor_reply_translated = None
        consultation.doctor_reply_lang = None

    db.commit()
    db.refresh(consultation)
    return _serialize_doctor_detail(db, consultation, doctor)


def get_claimed_consultation_for_reply(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
) -> Consultation:
    """Require that the signed-in doctor has already claimed this consultation."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation first.")
    return consultation


def ask_doctor_question(
    db: Session,
    consultation_id: uuid.UUID,
    doctor: User,
    question_text: str,
) -> DoctorQuestionItem:
    """Add a follow-up question from the doctor (max 5 per consultation)."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id is None:
        consultation.doctor_id = doctor.id
        consultation.claimed_at = datetime.now(timezone.utc)

    count = int(
        db.scalar(
            select(func.count(DoctorQuestion.id)).where(
                DoctorQuestion.consultation_id == consultation.id
            )
        )
        or 0
    )
    if count >= 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Maximum 5 follow-up questions allowed per consultation.",
        )

    question = DoctorQuestion(
        consultation_id=consultation.id,
        doctor_id=doctor.id,
        question_text=question_text.strip(),
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return DoctorQuestionItem.model_validate(question)


def get_doctor_consultation_file(
    db: Session,
    consultation_id: uuid.UUID,
    file_id: uuid.UUID,
    doctor: User,
) -> ConsultationFile:
    """Return a file only to the doctor who has claimed its consultation."""
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    record = db.scalar(
        select(ConsultationFile).where(
            ConsultationFile.id == file_id,
            ConsultationFile.consultation_id == consultation.id,
        )
    )
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation first.")
    return record
