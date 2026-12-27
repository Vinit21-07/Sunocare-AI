import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

from app.models.consultation import ConsultationStatus

FIXED_REPLY_NOTICE = (
    "This is a doctor's note, not a legal e-prescription."
)


class ConsultationFileMeta(BaseModel):
    """Safe metadata for an uploaded file (never includes raw bytes or user filename)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: str
    doc_date_text: str | None
    filename_safe: str
    mime: str
    size_bytes: int
    created_at: datetime


class DoctorQuestionItem(BaseModel):
    """Follow-up question asked by a doctor and optional patient answer."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    question_text: str
    answer_text: str | None
    asked_at: datetime
    answered_at: datetime | None


class QuestionAnswerRequest(BaseModel):
    """Patient answer to a doctor follow-up question."""

    text: str

    @field_validator("text")
    @classmethod
    def validate_answer(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Answer cannot be empty.")
        if len(cleaned) > 500:
            raise ValueError("Answer must be at most 500 characters.")
        return cleaned


class IntakeDraftRequest(BaseModel):
    """Autosave payload for creating or updating the guest patient's open draft."""

    patient_language: str | None = None
    helper_role: Literal["self", "caregiver"] | None = None
    consent_accepted: bool | None = None
    transcript_original: str | None = None
    transcript_edited: str | None = None
    translation_en: str | None = None
    translation_provider: str | None = None
    symptoms: list[str] | None = None
    body_areas: list[str] | None = None
    duration_text: str | None = None
    severity: int | None = None
    allergies_text: str | None = None
    medicines_text: str | None = None
    voice_listen_consent: bool | None = None

    @field_validator("severity")
    @classmethod
    def validate_severity(cls, value: int | None) -> int | None:
        if value is not None and (value < 0 or value > 10):
            raise ValueError("Severity must be between 0 and 10.")
        return value


class IntakeConsultationResponse(BaseModel):
    """Consultation state returned to the guest patient."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    status: ConsultationStatus
    access_code: str | None
    patient_language: str | None
    helper_role: str | None
    consent_at: datetime | None
    transcript_original: str | None
    transcript_edited: str | None
    translation_en: str | None
    translation_provider: str | None
    symptoms: list[str] | None
    body_areas: list[str] | None
    duration_text: str | None
    severity: int | None
    allergies_text: str | None
    medicines_text: str | None
    intake_details: dict | None = None
    callback_consent: bool = False
    submitted_at: datetime | None
    doctor_advice_level: str | None = None
    doctor_followup_text: str | None = None
    doctor_reply_text: str | None
    doctor_reply_translated: str | None
    doctor_reply_lang: str | None
    doctor_reply_notice: str = FIXED_REPLY_NOTICE
    replied_at: datetime | None
    claimed_at: datetime | None
    readback_confirmed_at: datetime | None = None
    translation_warnings: list[str] = []
    extracted_facts: list[dict[str, str]] | None = None
    patient_facts_confirmed_at: datetime | None = None
    voice_listen_consent: bool = False
    created_at: datetime
    updated_at: datetime


class IntakeStatusResponse(BaseModel):
    """Status and doctor reply payload for GET /api/intake/status."""

    id: uuid.UUID | None
    status: ConsultationStatus | None
    access_code: str | None
    patient_language: str | None
    submitted_at: datetime | None
    claimed_at: datetime | None
    doctor_advice_level: str | None = None
    doctor_followup_text: str | None = None
    doctor_reply_text: str | None
    doctor_reply_translated: str | None
    doctor_reply_lang: str | None
    doctor_reply_notice: str = FIXED_REPLY_NOTICE
    replied_at: datetime | None
    reply_unseen: bool = False
    questions: list[DoctorQuestionItem] = []


class PatientReplyResponse(BaseModel):
    """Doctor reply shown to the patient who owns the consultation."""

    text: str | None = None
    text_language: str | None = None
    translated_text: str | None = None
    translated_language: str | None = None
    translation_failed: bool = False
    advice_level: str | None = None
    followup_text: str | None = None
    notice: str = FIXED_REPLY_NOTICE
    replied_at: datetime | None = None
    files: list[ConsultationFileMeta] = []
