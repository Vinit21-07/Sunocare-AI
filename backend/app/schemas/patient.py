import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, field_validator

from app.core.languages import get_language, is_selectable
from app.models.consultation import ConsultationStatus


class DashboardUserSummary(BaseModel):
    """Minimal user info displayed on the patient dashboard."""

    full_name: str


class DashboardCounts(BaseModel):
    """Consultation status counts for the authenticated patient."""

    total: int
    draft: int
    submitted: int
    reviewed: int


class RecentConsultationItem(BaseModel):
    """Summary item for a patient's recent consultation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    status: ConsultationStatus
    created_at: datetime


class PatientDashboardResponse(BaseModel):
    """Response payload for GET /api/patient/dashboard."""

    user: DashboardUserSummary
    profile_complete: bool
    preferred_language: str | None = None
    counts: DashboardCounts
    recent_consultations: list[RecentConsultationItem]


class PatientProfileResponse(BaseModel):
    """Response payload for GET /api/patient/profile and PUT /api/patient/profile."""

    full_name: str
    email: str | None
    preferred_language: str | None
    date_of_birth: date | None
    profile_complete: bool


class PatientProfileUpdateRequest(BaseModel):
    """Validated payload for updating the signed-in patient's profile."""

    full_name: str
    preferred_language: str
    date_of_birth: date | None = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2 or len(cleaned) > 100:
            raise ValueError("Full name must be between 2 and 100 characters.")
        return cleaned

    @field_validator("preferred_language")
    @classmethod
    def validate_preferred_language(cls, value: str) -> str:
        code = value.strip()
        if get_language(code) is None:
            raise ValueError("Unknown language")
        if not is_selectable(code):
            raise ValueError("This language is planned but not available yet")
        return code

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: date | None) -> date | None:
        if value is None:
            return None
        today = date.today()
        if value > today:
            raise ValueError("Date of birth cannot be in the future.")
        try:
            min_date = today.replace(year=today.year - 120)
        except ValueError:
            # Handle Feb 29 on leap years
            min_date = today.replace(year=today.year - 120, day=28)
        if value < min_date:
            raise ValueError("Date of birth cannot be more than 120 years ago.")
        return value
