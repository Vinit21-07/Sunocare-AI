from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.patient_profile import PatientProfile
from app.models.user import User
from app.schemas.patient import PatientProfileResponse, PatientProfileUpdateRequest


def get_patient_profile(db: Session, patient: User) -> PatientProfileResponse:
    """Return the signed-in patient's profile, or null defaults if not yet created."""
    profile = db.scalar(
        select(PatientProfile).where(PatientProfile.user_id == patient.id)
    )
    preferred_language = profile.preferred_language if profile else None
    date_of_birth = profile.date_of_birth if profile else None

    return PatientProfileResponse(
        full_name=patient.full_name,
        email=patient.email,
        preferred_language=preferred_language,
        date_of_birth=date_of_birth,
        profile_complete=bool(preferred_language),
    )


def update_patient_profile(
    db: Session,
    patient: User,
    payload: PatientProfileUpdateRequest,
) -> PatientProfileResponse:
    """Update user full_name and upsert patient_profiles in a single transaction."""
    patient.full_name = payload.full_name

    profile = db.scalar(
        select(PatientProfile).where(PatientProfile.user_id == patient.id)
    )
    if profile is None:
        profile = PatientProfile(
            user_id=patient.id,
            preferred_language=payload.preferred_language,
            date_of_birth=payload.date_of_birth,
        )
        db.add(profile)
    else:
        profile.preferred_language = payload.preferred_language
        profile.date_of_birth = payload.date_of_birth

    db.commit()
    db.refresh(patient)
    db.refresh(profile)

    return PatientProfileResponse(
        full_name=patient.full_name,
        email=patient.email,
        preferred_language=profile.preferred_language,
        date_of_birth=profile.date_of_birth,
        profile_complete=bool(profile.preferred_language),
    )
