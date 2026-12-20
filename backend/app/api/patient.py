from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.patient import PatientDashboardResponse
from app.services.dashboard_service import get_patient_dashboard

router = APIRouter(prefix="/patient", tags=["patient"])


@router.get("/dashboard", response_model=PatientDashboardResponse)
def patient_dashboard(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> PatientDashboardResponse:
    """Return real consultation counts and recent consultations for the signed-in patient."""
    return get_patient_dashboard(db, current_user)
