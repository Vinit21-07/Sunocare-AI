from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.doctor import DoctorDashboardResponse
from app.services.doctor_dashboard_service import get_doctor_dashboard

router = APIRouter(prefix="/doctor", tags=["doctor"])


@router.get("/dashboard", response_model=DoctorDashboardResponse)
def doctor_dashboard(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> DoctorDashboardResponse:
    """Return privacy-scoped counts, review queue, recently reviewed, and 14-day activity."""
    return get_doctor_dashboard(db, current_user)
