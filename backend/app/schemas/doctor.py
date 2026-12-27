import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.consultation import ConsultationStatus
from app.schemas.intake import FIXED_REPLY_NOTICE, ConsultationFileMeta, DoctorQuestionItem


class DoctorUserSummary(BaseModel):
    """Minimal doctor identity displayed on the dashboard."""

    full_name: str


class DoctorDashboardCounts(BaseModel):
    """Consultation and patient counts scoped to the signed-in doctor and open queue."""

    open: int = 0
    mine: int = 0
    awaiting_review: int
    reviewed: int
    replied: int = 0
    patients: int


class DoctorQueueItem(BaseModel):
    """Data-minimized consultation summary for doctor review lists (never exposes email or access_code)."""

    id: uuid.UUID
    patient_name: str
    patient_language: str | None = None
    symptoms: list[str] | None = None
    status: ConsultationStatus
    submitted_at: datetime | None


class DoctorQueuePage(BaseModel):
    """One cursor-paginated slice of the doctor queue."""

    items: list[DoctorQueueItem]
    next_cursor: str | None = None


class DoctorActivityPoint(BaseModel):
    """Daily submission count for the 14-day activity chart."""

    date: str
    submitted_count: int


class DoctorDashboardResponse(BaseModel):
    """Response payload for GET /api/doctor/dashboard."""

    user: DoctorUserSummary
    counts: DoctorDashboardCounts
    queue: list[DoctorQueueItem]
    recent_reviewed: list[DoctorQueueItem]
    activity: list[DoctorActivityPoint]


class DoctorConsultationDetail(BaseModel):
    """Full consultation detail for a doctor (never exposes email or access_code)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    doctor_id: uuid.UUID | None
    status: ConsultationStatus
    patient_language: str | None
    helper_role: str | None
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
    consent_at: datetime | None
    submitted_at: datetime | None
    claimed_at: datetime | None
    extracted_facts: list[dict[str, str]] | None = None
    patient_facts_confirmed_at: datetime | None = None
    doctor_facts_approved_at: datetime | None = None
    intake_details: dict | None = None
    callback_consent: bool = False
    callback_phone: str | None = None
    doctor_note: str | None
    doctor_advice_level: str | None = None
    doctor_followup_text: str | None = None
    doctor_reply_text: str | None
    doctor_reply_translated: str | None
    doctor_reply_lang: str | None
    doctor_reply_translation_failed: bool = False
    doctor_reply_source_lang: str | None = None
    doctor_reply_notice: str = FIXED_REPLY_NOTICE
    doctor_attested_at: datetime | None = None
    voice_listen_consent: bool = False
    replied_at: datetime | None
    files: list[ConsultationFileMeta] = []
    questions: list[DoctorQuestionItem] = []


class DoctorReviewRequest(BaseModel):
    """Payload for saving a doctor note and marking a consultation reviewed."""

    doctor_note: str = ""


class DoctorReplyRequest(BaseModel):
    """Payload for replying to a patient consultation. No medicine fields."""

    text: str = ""
    text_language: str | None = None
    translated_text: str | None = None
    translated_language: str | None = None
    advice_level: Literal[
        "come_now",
        "visit_within_2_3_days",
        "within_2_3_days",
        "routine",
        "emergency_go_now",
        "not_selected",
    ] = "not_selected"
    followup_text: str | None = None
    attested: bool = False
    file_ids: list[uuid.UUID] = Field(default_factory=list, max_length=6)

    @field_validator("text")
    @classmethod
    def validate_reply_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) > 4000:
            raise ValueError("Reply must be at most 4000 characters.")
        return cleaned

    @field_validator("followup_text", "translated_text")
    @classmethod
    def validate_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) > 4000:
            raise ValueError("Text must be at most 4000 characters.")
        return cleaned or None

    @field_validator("followup_text")
    @classmethod
    def validate_followup_text(cls, value: str | None) -> str | None:
        if value is not None and len(value) > 500:
            raise ValueError("Follow-up note must be at most 500 characters.")
        return value

    @model_validator(mode="after")
    def require_attestation_and_content(self) -> "DoctorReplyRequest":
        if self.attested is not True:
            raise ValueError(
                "Attestation is required. Confirm this is your own advice before sending."
            )
        if self.advice_level == "within_2_3_days":
            self.advice_level = "visit_within_2_3_days"
        if not self.text and not self.file_ids:
            raise ValueError("Add text, a voice message, or an image before sending.")
        return self


class DoctorQuestionCreateRequest(BaseModel):
    """Payload for asking the patient a follow-up question (max 300 chars)."""

    text: str

    @field_validator("text")
    @classmethod
    def validate_question_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty.")
        if len(cleaned) > 300:
            raise ValueError("Question must be at most 300 characters.")
        return cleaned
