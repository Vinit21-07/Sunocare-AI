from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.patient import (
    PatientDashboardResponse,
    PatientProfileResponse,
    PatientProfileUpdateRequest,
)
from app.services.dashboard_service import get_patient_dashboard
from app.services.profile_service import get_patient_profile, update_patient_profile

router = APIRouter(prefix="/patient", tags=["patient"])


@router.get("/dashboard", response_model=PatientDashboardResponse)
def patient_dashboard(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> PatientDashboardResponse:
    """Return real consultation counts and recent consultations for the signed-in patient."""
    return get_patient_dashboard(db, current_user)


@router.get("/profile", response_model=PatientProfileResponse)
def read_patient_profile(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> PatientProfileResponse:
    """Return the signed-in patient's profile."""
    return get_patient_profile(db, current_user)


@router.put("/profile", response_model=PatientProfileResponse)
def save_patient_profile(
    payload: PatientProfileUpdateRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> PatientProfileResponse:
    """Update the signed-in patient's name, preferred language, and optional date of birth."""
    return update_patient_profile(db, current_user, payload)
