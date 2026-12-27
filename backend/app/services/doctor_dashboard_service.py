import base64
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.core.languages import has_translation
from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from app.models.doctor_question import DoctorQuestion
from app.models.user import User

from app.providers.translate.base import TranslationProvider, TranslationProviderError
from app.providers.translate.factory import get_translation_provider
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
    if not doctor.is_verified:
        today_utc = datetime.now(UTC).date()
        start_date = today_utc - timedelta(days=13)
        return DoctorDashboardResponse(
            user=DoctorUserSummary(full_name=doctor.full_name),
            counts=DoctorDashboardCounts(
                open=0, mine=0, awaiting_review=0, reviewed=0, replied=0, patients=0
            ),
            queue=[],
            recent_reviewed=[],
            activity=[
                DoctorActivityPoint(date=(start_date + timedelta(days=i)).isoformat(), submitted_count=0)
                for i in range(14)
            ],
        )
    non_draft_statuses = (ConsultationStatus.SUBMITTED, ConsultationStatus.REVIEWED, ConsultationStatus.REPLIED)
    open_count = int(db.scalar(select(func.count(Consultation.id)).where(
        Consultation.status == ConsultationStatus.SUBMITTED, Consultation.doctor_id.is_(None)
    )) or 0)
    status_rows = db.execute(select(Consultation.status, func.count(Consultation.id)).where(
        Consultation.doctor_id == doctor.id, Consultation.status.in_(non_draft_statuses)
    ).group_by(Consultation.status)).all()
    status_counts = {ConsultationStatus.SUBMITTED: 0, ConsultationStatus.REVIEWED: 0, ConsultationStatus.REPLIED: 0}
    for status_val, count_val in status_rows:
        status_counts[status_val] = int(count_val)
    distinct_patients = db.scalar(select(func.count(func.distinct(Consultation.patient_id))).where(
        Consultation.doctor_id == doctor.id, Consultation.status.in_(non_draft_statuses)
    ))

    def queue_rows(statuses, limit, order):
        return db.execute(select(Consultation.id, User.full_name, Consultation.patient_language,
            Consultation.symptoms, Consultation.status, Consultation.submitted_at)
            .join(User, Consultation.patient_id == User.id)
            .where(Consultation.doctor_id == doctor.id, Consultation.status.in_(statuses))
            .order_by(*order).limit(limit)).all()

    queue_rows_data = queue_rows((ConsultationStatus.SUBMITTED,), 10,
        (Consultation.submitted_at.asc().nulls_last(), Consultation.created_at.asc()))
    recent_reviewed_rows = queue_rows((ConsultationStatus.REVIEWED, ConsultationStatus.REPLIED), 5,
        (Consultation.updated_at.desc(), Consultation.submitted_at.desc().nulls_last()))
    today_utc = datetime.now(UTC).date()
    start_date = today_utc - timedelta(days=13)
    start_dt = datetime(start_date.year, start_date.month, start_date.day, tzinfo=UTC)
    activity_timestamps = db.scalars(select(Consultation.submitted_at).where(
        Consultation.doctor_id == doctor.id, Consultation.status.in_(non_draft_statuses),
        Consultation.submitted_at.is_not(None), Consultation.submitted_at >= start_dt
    )).all()
    counts_by_date = {(start_date + timedelta(days=offset)).isoformat(): 0 for offset in range(14)}
    for timestamp in activity_timestamps:
        if timestamp is not None:
            day_key = timestamp.astimezone(UTC).date().isoformat()
            if day_key in counts_by_date:
                counts_by_date[day_key] += 1
    activity = [DoctorActivityPoint(date=day, submitted_count=count) for day, count in counts_by_date.items()]
    mine_count = status_counts[ConsultationStatus.SUBMITTED] + status_counts[ConsultationStatus.REVIEWED]

    def to_item(row):
        return DoctorQueueItem(id=row.id, patient_name=row.full_name, patient_language=row.patient_language,
            symptoms=row.symptoms, status=row.status, submitted_at=row.submitted_at)

    return DoctorDashboardResponse(
        user=DoctorUserSummary(full_name=doctor.full_name),
        counts=DoctorDashboardCounts(open=open_count, mine=mine_count,
            awaiting_review=status_counts[ConsultationStatus.SUBMITTED],
            reviewed=status_counts[ConsultationStatus.REVIEWED], replied=status_counts[ConsultationStatus.REPLIED],
            patients=int(distinct_patients or 0)),
        queue=[to_item(row) for row in queue_rows_data],
        recent_reviewed=[to_item(row) for row in recent_reviewed_rows],
        activity=activity,
    )


def _encode_queue_cursor(row, scope: str, doctor_id: uuid.UUID) -> str:
    timestamp = row.cursor_time.isoformat() if row.cursor_time is not None else None
    raw = f"{scope}|{doctor_id}|{timestamp or ''}|{row.created_at.isoformat()}|{row.id}"
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def _decode_queue_cursor(cursor: str, scope: str, doctor_id: uuid.UUID) -> tuple[datetime | None, datetime, uuid.UUID]:
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        cursor_scope, cursor_doctor, timestamp_text, created_text, id_text = (
            base64.urlsafe_b64decode(padded.encode()).decode().split("|", 4)
        )
        if cursor_scope != scope or uuid.UUID(cursor_doctor) != doctor_id:
            raise ValueError("Cursor belongs to another queue.")
        timestamp = datetime.fromisoformat(timestamp_text) if timestamp_text else None
        created_at = datetime.fromisoformat(created_text)
        return timestamp, created_at, uuid.UUID(id_text)
    except (ValueError, TypeError, UnicodeDecodeError):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid queue cursor.") from None


def list_doctor_queue(
    db: Session,
    doctor: User,
    scope: str,
    limit: int = 50,
    cursor: str | None = None,
) -> tuple[list[DoctorQueueItem], str | None]:
    if not doctor.is_verified:
        return [], None
    limit = max(1, min(limit, 100))
    timestamp_expr = Consultation.replied_at if scope == "replied" else Consultation.submitted_at
    stmt = select(
        Consultation.id, User.full_name, Consultation.patient_language, Consultation.symptoms,
        Consultation.status, Consultation.submitted_at, Consultation.created_at,
        timestamp_expr.label("cursor_time"),
    ).join(User, Consultation.patient_id == User.id)
    if scope == "open":
        stmt = stmt.where(Consultation.status == ConsultationStatus.SUBMITTED, Consultation.doctor_id.is_(None))
        stmt = stmt.order_by(Consultation.submitted_at.asc().nulls_last(), Consultation.created_at.asc(), Consultation.id.asc())
    elif scope == "replied":
        stmt = stmt.where(Consultation.doctor_id == doctor.id, Consultation.status == ConsultationStatus.REPLIED)
        stmt = stmt.order_by(Consultation.replied_at.desc().nulls_last(), Consultation.created_at.desc(), Consultation.id.desc())
    else:
        stmt = stmt.where(Consultation.doctor_id == doctor.id,
            Consultation.status.in_((ConsultationStatus.SUBMITTED, ConsultationStatus.REVIEWED)))
        stmt = stmt.order_by(Consultation.submitted_at.asc().nulls_last(), Consultation.created_at.asc(), Consultation.id.asc())

    cursor_owner = doctor.id if scope != "open" else uuid.UUID(int=0)
    if cursor:
        last_time, last_created, last_id = _decode_queue_cursor(cursor, scope, cursor_owner)
        if scope == "mine":
            if last_time is None:
                cursor_filter = or_(
                    Consultation.submitted_at.is_(None) & (Consultation.created_at > last_created),
                    Consultation.submitted_at.is_(None) & (Consultation.created_at == last_created) & (Consultation.id > last_id),
                )
            else:
                cursor_filter = or_(
                    Consultation.submitted_at.is_(None),
                    Consultation.submitted_at > last_time,
                    (Consultation.submitted_at == last_time) & (Consultation.created_at > last_created),
                    (Consultation.submitted_at == last_time) & (Consultation.created_at == last_created) & (Consultation.id > last_id),
                )
            stmt = stmt.where(cursor_filter)
        elif scope == "open" and last_time is not None:
            cursor_filter = or_(
                Consultation.submitted_at.is_(None),
                Consultation.submitted_at > last_time,
                (Consultation.submitted_at == last_time) & (Consultation.created_at > last_created),
                (Consultation.submitted_at == last_time) & (Consultation.created_at == last_created) & (Consultation.id > last_id),
            )
            stmt = stmt.where(cursor_filter)
        elif last_time is None:
            if scope == "replied":
                cursor_filter = or_(
                    timestamp_expr.is_(None) & (Consultation.created_at < last_created),
                    timestamp_expr.is_(None) & (Consultation.created_at == last_created) & (Consultation.id < last_id),
                )
            else:
                cursor_filter = or_(
                    timestamp_expr.is_(None) & (Consultation.created_at > last_created),
                    timestamp_expr.is_(None) & (Consultation.created_at == last_created) & (Consultation.id > last_id),
                )
            stmt = stmt.where(cursor_filter)
        elif scope == "replied":
            cursor_filter = or_(
                timestamp_expr < last_time,
                (timestamp_expr == last_time) & (Consultation.created_at < last_created),
                (timestamp_expr == last_time) & (Consultation.created_at == last_created) & (Consultation.id < last_id),
            )
            stmt = stmt.where(cursor_filter)
        else:
            cursor_filter = or_(
                timestamp_expr.is_(None),
                timestamp_expr > last_time,
                (timestamp_expr == last_time) & (Consultation.created_at > last_created),
                (timestamp_expr == last_time) & (Consultation.created_at == last_created) & (Consultation.id > last_id),
            )
            stmt = stmt.where(cursor_filter)

    # The cursor is scope-bound so it cannot be reused across queue orderings or doctors.
    rows = db.execute(stmt.limit(limit + 1)).all()
    has_more = len(rows) > limit
    page_rows = rows[:limit]
    next_cursor = _encode_queue_cursor(page_rows[-1], scope, cursor_owner) if has_more and page_rows else None
    items = [DoctorQueueItem(id=row.id, patient_name=row.full_name, patient_language=row.patient_language,
        symptoms=row.symptoms, status=row.status, submitted_at=row.submitted_at) for row in page_rows]
    return items, next_cursor


def _get_accessible_consultation(db: Session, consultation_id: uuid.UUID, doctor: User) -> Consultation:
    if not doctor.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctor account is pending verification.",
        )
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
    if consultation is None or consultation.status == ConsultationStatus.DRAFT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
    is_open = consultation.status == ConsultationStatus.SUBMITTED and consultation.doctor_id is None
    if not (is_open or consultation.doctor_id == doctor.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    return consultation


def _serialize_doctor_detail(db: Session, consultation: Consultation, doctor: User) -> DoctorConsultationDetail:
    files = list(db.scalars(select(ConsultationFile).where(ConsultationFile.consultation_id == consultation.id)
        .order_by(ConsultationFile.created_at.asc())).all())
    questions = list(db.scalars(select(DoctorQuestion).where(DoctorQuestion.consultation_id == consultation.id)
        .order_by(DoctorQuestion.asked_at.asc())).all())
    is_claimed_by_me = consultation.doctor_id == doctor.id
    return DoctorConsultationDetail(
        id=consultation.id, doctor_id=consultation.doctor_id, status=consultation.status,
        patient_language=consultation.patient_language, helper_role=consultation.helper_role,
        transcript_original=consultation.transcript_original, transcript_edited=consultation.transcript_edited,
        translation_en=consultation.translation_en, translation_provider=consultation.translation_provider,
        symptoms=consultation.symptoms, body_areas=consultation.body_areas, duration_text=consultation.duration_text,
        severity=consultation.severity, allergies_text=consultation.allergies_text, medicines_text=consultation.medicines_text,
        consent_at=consultation.consent_at, submitted_at=consultation.submitted_at, claimed_at=consultation.claimed_at,
        extracted_facts=consultation.extracted_facts, patient_facts_confirmed_at=consultation.patient_facts_confirmed_at,
        doctor_facts_approved_at=consultation.doctor_facts_approved_at,
        intake_details=consultation.intake_details, callback_consent=consultation.callback_consent,
        callback_phone=consultation.callback_phone if (is_claimed_by_me and consultation.callback_consent) else None,
        doctor_note=consultation.doctor_note, doctor_advice_level=consultation.doctor_advice_level,
        doctor_followup_text=consultation.doctor_followup_text, doctor_reply_text=consultation.doctor_reply_text,
        doctor_reply_translated=consultation.doctor_reply_translated, doctor_reply_lang=consultation.doctor_reply_lang,
        doctor_reply_translation_failed=bool(consultation.doctor_reply_text
            and (consultation.doctor_reply_source_lang or "en-IN") != (consultation.patient_language or "en-IN")
            and consultation.doctor_reply_lang != (consultation.patient_language or "en-IN")), 
        doctor_reply_source_lang=consultation.doctor_reply_source_lang, doctor_reply_notice=FIXED_REPLY_NOTICE,
        doctor_attested_at=consultation.doctor_attested_at, voice_listen_consent=consultation.voice_listen_consent,
        replied_at=consultation.replied_at, files=[ConsultationFileMeta.model_validate(f) for f in files],
        questions=[DoctorQuestionItem.model_validate(q) for q in questions],
    )


def get_doctor_consultation_detail(db: Session, consultation_id: uuid.UUID, doctor: User) -> DoctorConsultationDetail:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    return _serialize_doctor_detail(db, consultation, doctor)


def claim_consultation(db: Session, consultation_id: uuid.UUID, doctor: User) -> DoctorConsultationDetail:
    now = datetime.now(UTC)
    try:
        result = db.execute(update(Consultation).where(Consultation.id == consultation_id,
            Consultation.status == ConsultationStatus.SUBMITTED, Consultation.doctor_id.is_(None))
            .values(doctor_id=doctor.id, claimed_at=now).returning(Consultation.id))
        claimed_id = result.scalar_one_or_none()
        if claimed_id is None:
            db.rollback()
            existing = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
            if existing is None or existing.status == ConsultationStatus.DRAFT:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Consultation has already been claimed.")
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id))
    assert consultation is not None
    return _serialize_doctor_detail(db, consultation, doctor)


def review_consultation(db: Session, consultation_id: uuid.UUID, doctor: User, doctor_note: str) -> DoctorConsultationDetail:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation before reviewing it.")
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id).with_for_update())
    if consultation is None or consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Consultation ownership changed. Please retry.")
    consultation.doctor_note = doctor_note.strip() or None
    consultation.status = ConsultationStatus.REVIEWED
    db.commit()
    db.refresh(consultation)
    return _serialize_doctor_detail(db, consultation, doctor)


def approve_patient_facts(db: Session, consultation_id: uuid.UUID, doctor: User) -> DoctorConsultationDetail:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation before approving facts.")
    if consultation.patient_facts_confirmed_at is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="The patient has not confirmed the extracted facts.")
    consultation = db.scalar(select(Consultation).where(Consultation.id == consultation_id).with_for_update())
    if consultation is None or consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Consultation ownership changed. Please retry.")
    consultation.doctor_facts_approved_at = datetime.now(UTC)
    db.commit()
    db.refresh(consultation)
    return _serialize_doctor_detail(db, consultation, doctor)


async def reply_to_consultation(
    db: Session, consultation_id: uuid.UUID, doctor: User, reply_text: str, *, advice_level: str = "not_selected",
    followup_text: str | None = None, text_language: str | None = None, translated_text: str | None = None,
    translated_language: str | None = None, file_ids: list[uuid.UUID] | None = None,
    translator: TranslationProvider | None = None,
) -> DoctorConsultationDetail:
    consultation = db.scalar(
        select(Consultation).where(Consultation.id == consultation_id)
    )
    if consultation is None or consultation.status == ConsultationStatus.DRAFT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation before replying.")
    allowed_file_ids = file_ids or []
    if allowed_file_ids:
        attached = list(db.scalars(select(ConsultationFile).where(ConsultationFile.id.in_(allowed_file_ids),
            ConsultationFile.consultation_id == consultation.id, ConsultationFile.kind.in_(("rx_voice", "rx_image")))).all())
        if {item.id for item in attached} != set(allowed_file_ids):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="One or more reply files are invalid.")
    consultation_id_snapshot = consultation.id
    now = datetime.now(UTC)
    source_language = text_language or doctor.speaking_language or "en-IN"
    target_language = consultation.patient_language or "en-IN"
    consultation.doctor_reply_text = reply_text.strip()
    consultation.doctor_reply_source_lang = source_language
    consultation.doctor_advice_level = advice_level
    consultation.doctor_followup_text = followup_text
    consultation.doctor_attested_at = now
    consultation.patient_reply_seen_at = None
    consultation.replied_at = now
    consultation.status = ConsultationStatus.REPLIED
    translated_result: str | None = None
    translated_result_language: str | None = None
    if translated_text and translated_language:
        if translated_language != target_language:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Translation language must match the patient's selected language.")
        translated_result = translated_text.strip()
        translated_result_language = translated_language
    elif source_language == target_language:
        translated_result = reply_text.strip()
        translated_result_language = target_language
    elif has_translation(source_language) and has_translation(target_language):
        try:
            result = await (translator or get_translation_provider()).translate(reply_text.strip(), source_language, target_language)
            translated_result = result.translated_text
            translated_result_language = target_language
        except (TranslationProviderError, ValueError, RuntimeError):
            translated_result = None
            translated_result_language = None

    try:
        # End the read transaction before external provider latency; lock only during persistence.
        db.rollback()
        locked = db.scalar(
            select(Consultation).where(Consultation.id == consultation_id_snapshot).with_for_update()
        )
        if locked is None or locked.doctor_id != doctor.id:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Consultation ownership changed. Reply was not saved.")
        locked.doctor_reply_text = reply_text.strip()
        locked.doctor_reply_source_lang = source_language
        locked.doctor_advice_level = advice_level
        locked.doctor_followup_text = followup_text
        locked.doctor_attested_at = now
        locked.patient_reply_seen_at = None
        locked.replied_at = now
        locked.status = ConsultationStatus.REPLIED
        locked.doctor_reply_translated = translated_result
        locked.doctor_reply_lang = translated_result_language
        db.commit()
    except Exception:
        db.rollback()
        raise
    saved = db.scalar(select(Consultation).where(Consultation.id == consultation_id_snapshot))
    assert saved is not None
    return _serialize_doctor_detail(db, saved, doctor)


def get_claimed_consultation_for_reply(db: Session, consultation_id: uuid.UUID, doctor: User) -> Consultation:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation first.")
    return consultation


def ask_doctor_question(db: Session, consultation_id: uuid.UUID, doctor: User, text: str) -> DoctorQuestionItem:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    if consultation.doctor_id != doctor.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Claim this consultation first.")
    existing_count = int(db.scalar(select(func.count(DoctorQuestion.id)).where(
        DoctorQuestion.consultation_id == consultation.id)) or 0)
    if existing_count >= 5:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Question limit reached.")
    question = DoctorQuestion(consultation_id=consultation.id, doctor_id=doctor.id, text=text.strip())
    db.add(question)
    db.commit()
    db.refresh(question)
    return DoctorQuestionItem.model_validate(question)


def get_doctor_consultation_file(db: Session, consultation_id: uuid.UUID, file_id: uuid.UUID, doctor: User) -> ConsultationFile:
    consultation = _get_accessible_consultation(db, consultation_id, doctor)
    record = db.scalar(select(ConsultationFile).where(ConsultationFile.id == file_id,
        ConsultationFile.consultation_id == consultation.id))
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    return record
