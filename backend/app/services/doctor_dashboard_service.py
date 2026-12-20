from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.user import User
from app.schemas.doctor import (
    DoctorActivityPoint,
    DoctorDashboardCounts,
    DoctorDashboardResponse,
    DoctorQueueItem,
    DoctorUserSummary,
)


def get_doctor_dashboard(db: Session, doctor: User) -> DoctorDashboardResponse:
    """Build privacy-scoped dashboard counts, queues, and 14-day UTC activity for a doctor."""
    # Only non-draft consultations assigned to this doctor are ever visible.
    non_draft_statuses = (ConsultationStatus.SUBMITTED, ConsultationStatus.REVIEWED)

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
            Consultation.status,
            Consultation.submitted_at,
        )
        .join(User, Consultation.patient_id == User.id)
        .where(
            Consultation.doctor_id == doctor.id,
            Consultation.status == ConsultationStatus.REVIEWED,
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

    return DoctorDashboardResponse(
        user=DoctorUserSummary(full_name=doctor.full_name),
        counts=DoctorDashboardCounts(
            awaiting_review=status_counts[ConsultationStatus.SUBMITTED],
            reviewed=status_counts[ConsultationStatus.REVIEWED],
            patients=int(distinct_patients or 0),
        ),
        queue=[
            DoctorQueueItem(
                id=row.id,
                patient_name=row.full_name,
                status=row.status,
                submitted_at=row.submitted_at,
            )
            for row in queue_rows
        ],
        recent_reviewed=[
            DoctorQueueItem(
                id=row.id,
                patient_name=row.full_name,
                status=row.status,
                submitted_at=row.submitted_at,
            )
            for row in recent_reviewed_rows
        ],
        activity=activity,
    )
