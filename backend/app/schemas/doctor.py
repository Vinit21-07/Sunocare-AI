import uuid
from datetime import datetime

from pydantic import BaseModel

from app.models.consultation import ConsultationStatus


class DoctorUserSummary(BaseModel):
    """Minimal doctor identity displayed on the dashboard."""

    full_name: str


class DoctorDashboardCounts(BaseModel):
    """Consultation and patient counts scoped to the signed-in doctor."""

    awaiting_review: int
    reviewed: int
    patients: int


class DoctorQueueItem(BaseModel):
    """Data-minimized consultation summary for doctor review lists (never exposes email)."""

    id: uuid.UUID
    patient_name: str
    status: ConsultationStatus
    submitted_at: datetime | None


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
