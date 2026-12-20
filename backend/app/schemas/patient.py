import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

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
    counts: DashboardCounts
    recent_consultations: list[RecentConsultationItem]
