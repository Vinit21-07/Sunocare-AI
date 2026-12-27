import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Enum, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ConsultationStatus(str, enum.Enum):
    """Lifecycle status of a patient consultation."""

    DRAFT = "draft"
    SUBMITTED = "submitted"
    REVIEWED = "reviewed"
    REPLIED = "replied"


class Consultation(Base):
    """Patient consultation record storing patient-confirmed details and doctor replies."""

    __tablename__ = "consultations"
    __table_args__ = (
        CheckConstraint("severity IS NULL OR severity BETWEEN 0 AND 10", name="ck_consultations_severity_0_10"),
        CheckConstraint("audio_segment_seconds >= 0", name="ck_consultations_audio_segment_seconds_nonnegative"),
        CheckConstraint("symptoms IS NULL OR jsonb_typeof(symptoms) = 'array'", name="ck_consultations_symptoms_array"),
        CheckConstraint("body_areas IS NULL OR jsonb_typeof(body_areas) = 'array'", name="ck_consultations_body_areas_array"),
        CheckConstraint("intake_details IS NULL OR jsonb_typeof(intake_details) = 'object'", name="ck_consultations_intake_details_object"),
        CheckConstraint("extracted_facts IS NULL OR jsonb_typeof(extracted_facts) = 'array'", name="ck_consultations_extracted_facts_array"),

        Index("ix_consultations_open_queue_cursor", "submitted_at", "created_at", "id", postgresql_where=text("status = 'submitted' AND doctor_id IS NULL")),
        Index("ix_consultations_doctor_status_submitted_cursor", "doctor_id", "status", "submitted_at", "created_at", "id", postgresql_where=text("doctor_id IS NOT NULL")),
        Index("ix_consultations_doctor_replied_cursor", "doctor_id", "replied_at", "created_at", "id", postgresql_where=text("status = 'replied' AND doctor_id IS NOT NULL")),
        Index("ix_consultations_patient_latest_cursor", "patient_id", "submitted_at", "created_at", "id"),
        Index("ix_consultations_doctor_scope_cursor", "doctor_id", "created_at", "id", postgresql_where=text("status IN ('submitted', 'reviewed')")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    doctor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    clinic_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clinics.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[ConsultationStatus] = mapped_column(
        Enum(
            ConsultationStatus,
            name="consultation_status",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
        default=ConsultationStatus.DRAFT,
        server_default=ConsultationStatus.DRAFT.value,
    )
    access_code: Mapped[str | None] = mapped_column(String(8), nullable=True, index=True)
    patient_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    transcript_original: Mapped[str | None] = mapped_column(Text, nullable=True)
    transcript_edited: Mapped[str | None] = mapped_column(Text, nullable=True)
    translation_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    translation_provider: Mapped[str | None] = mapped_column(Text, nullable=True)
    symptoms: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    body_areas: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    duration_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    severity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    allergies_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    medicines_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    helper_role: Mapped[str | None] = mapped_column(String(16), nullable=True)
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    voice_listen_consent: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    audio_segment_seconds: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    intake_details: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    callback_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    callback_consent: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    doctor_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_advice_level: Mapped[str | None] = mapped_column(String(32), nullable=True)
    doctor_followup_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_reply_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_reply_translated: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_reply_lang: Mapped[str | None] = mapped_column(String(16), nullable=True)
    doctor_reply_source_lang: Mapped[str | None] = mapped_column(String(16), nullable=True)
    doctor_attested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    patient_reply_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    readback_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    extracted_facts: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    patient_facts_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    doctor_facts_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
