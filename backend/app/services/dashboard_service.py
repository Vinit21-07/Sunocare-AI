from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.patient_profile import PatientProfile
from app.models.user import User
from app.schemas.patient import (
    DashboardCounts,
    DashboardUserSummary,
    PatientDashboardResponse,
    RecentConsultationItem,
)


def get_patient_dashboard(db: Session, patient: User) -> PatientDashboardResponse:
    """Build real dashboard counts and up to 5 recent consultations for one patient."""
    rows = db.execute(
        select(Consultation.status, func.count(Consultation.id))
        .where(Consultation.patient_id == patient.id)
        .group_by(Consultation.status)
    ).all()

    status_totals: dict[ConsultationStatus, int] = {
        ConsultationStatus.DRAFT: 0,
        ConsultationStatus.SUBMITTED: 0,
        ConsultationStatus.REVIEWED: 0,
    }
    for status_value, count_value in rows:
        status_totals[status_value] = int(count_value)

    draft = status_totals[ConsultationStatus.DRAFT]
    submitted = status_totals[ConsultationStatus.SUBMITTED]
    reviewed = status_totals[ConsultationStatus.REVIEWED]

    recent = db.scalars(
        select(Consultation)
        .where(Consultation.patient_id == patient.id)
        .order_by(Consultation.created_at.desc(), Consultation.id.desc())
        .limit(5)
    ).all()

    profile = db.scalar(
        select(PatientProfile).where(PatientProfile.user_id == patient.id)
    )
    preferred_language = profile.preferred_language if profile else None

    return PatientDashboardResponse(
        user=DashboardUserSummary(full_name=patient.full_name),
        profile_complete=bool(preferred_language),
        preferred_language=preferred_language,
        counts=DashboardCounts(
            total=draft + submitted + reviewed,
            draft=draft,
            submitted=submitted,
            reviewed=reviewed,
        ),
        recent_consultations=[RecentConsultationItem.model_validate(item) for item in recent],
    )
