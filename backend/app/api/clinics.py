import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.languages import LANGUAGES_BY_CODE
from app.db.session import get_db
from app.models.clinic import Clinic, ClinicInvite, ClinicMember
from app.models.consultation import Consultation
from app.models.user import User, UserRole

router = APIRouter(tags=["clinics"])

PLAN_LIMITS: dict[str, int] = {
    "free": 100,
    "clinic": 1000,
    "enterprise": 10000,
}

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")


class ClinicCreateRequest(BaseModel):
    name: str
    slug: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2 or len(cleaned) > 120:
            raise ValueError("Clinic name must be between 2 and 120 characters.")
        return cleaned

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not _SLUG_RE.match(cleaned):
            raise ValueError("Slug must be 3-64 lowercase letters, numbers, or hyphens.")
        return cleaned


class ClinicLanguagesRequest(BaseModel):
    languages: list[str]

    @field_validator("languages")
    @classmethod
    def validate_langs(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("Select at least one language.")
        invalid = [code for code in v if code not in LANGUAGES_BY_CODE]
        if invalid:
            raise ValueError(f"Unknown language code(s): {', '.join(invalid)}")
        return list(dict.fromkeys(v))


class ClinicTestPlanRequest(BaseModel):
    plan: Literal["free", "clinic", "enterprise"]


def _require_member(db: Session, clinic_id: uuid.UUID, user: User, *, admin_only: bool = False) -> ClinicMember:
    member = db.scalar(
        select(ClinicMember).where(
            ClinicMember.clinic_id == clinic_id,
            ClinicMember.user_id == user.id,
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not belong to this clinic.",
        )
    if admin_only and member.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Clinic admin permission required.",
        )
    return member


@router.get("/clinics/public/{slug}")
def public_clinic_info(slug: str, db: Session = Depends(get_db)) -> dict[str, object]:
    """Public metadata for a clinic patient link or QR code (no private data)."""
    clinic = db.scalar(select(Clinic).where(Clinic.slug == slug.lower(), Clinic.is_active.is_(True)))
    if clinic is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found.")
    patient_path = f"/start?clinic={clinic.slug}"
    return {
        "name": clinic.name,
        "slug": clinic.slug,
        "allowed_languages": clinic.allowed_languages,
        "patient_link": patient_path,
        "qr_payload": patient_path,
    }


@router.post("/clinics", status_code=status.HTTP_201_CREATED)
def create_clinic(
    payload: ClinicCreateRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Create a new clinic and assign the creating doctor as clinic admin."""
    existing = db.scalar(select(Clinic).where(Clinic.slug == payload.slug))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Clinic slug already exists.")

    clinic = Clinic(
        name=payload.name,
        slug=payload.slug,
        plan="free",
        monthly_case_limit=PLAN_LIMITS["free"],
        payment_mode="test_only",
    )
    db.add(clinic)
    db.flush()
    db.add(ClinicMember(clinic_id=clinic.id, user_id=current_user.id, role="admin"))
    db.commit()
    db.refresh(clinic)
    return {
        "id": str(clinic.id),
        "name": clinic.name,
        "slug": clinic.slug,
        "plan": clinic.plan,
        "monthly_case_limit": clinic.monthly_case_limit,
        "payment_mode": clinic.payment_mode,
        "allowed_languages": clinic.allowed_languages,
        "patient_link": f"/start?clinic={clinic.slug}",
    }


@router.post("/clinics/{clinic_id}/invites", status_code=status.HTTP_201_CREATED)
def create_clinic_invite(
    clinic_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Generate a single-use doctor invite code (clinic admin only)."""
    _require_member(db, clinic_id, current_user, admin_only=True)
    code = f"CLN-{secrets.token_hex(6).upper()}"
    expires_at = datetime.now(UTC) + timedelta(days=7)
    invite = ClinicInvite(
        clinic_id=clinic_id,
        code=code,
        role="doctor",
        created_by=current_user.id,
        expires_at=expires_at,
    )
    db.add(invite)
    db.commit()
    return {"code": code, "role": "doctor", "expires_at": expires_at.isoformat()}


@router.put("/clinics/{clinic_id}/languages")
def update_clinic_languages(
    clinic_id: uuid.UUID,
    payload: ClinicLanguagesRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Set allowed languages for this clinic (clinic admin only)."""
    _require_member(db, clinic_id, current_user, admin_only=True)
    clinic = db.get(Clinic, clinic_id)
    if clinic is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found.")
    clinic.allowed_languages = payload.languages
    db.commit()
    return {"clinic_id": str(clinic.id), "allowed_languages": clinic.allowed_languages}


@router.get("/clinics/{clinic_id}/usage")
def get_clinic_usage(
    clinic_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Return metadata-only clinic usage and limits (never any medical text or patient names)."""
    _require_member(db, clinic_id, current_user, admin_only=True)
    clinic = db.get(Clinic, clinic_id)
    if clinic is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found.")

    total_cases = int(
        db.scalar(select(func.count(Consultation.id)).where(Consultation.clinic_id == clinic.id)) or 0
    )
    member_count = int(
        db.scalar(select(func.count(ClinicMember.id)).where(ClinicMember.clinic_id == clinic.id)) or 0
    )
    return {
        "clinic_id": str(clinic.id),
        "plan": clinic.plan,
        "payment_mode": "test_only",
        "monthly_case_limit": clinic.monthly_case_limit,
        "cases_used": total_cases,
        "remaining_cases": max(0, clinic.monthly_case_limit - total_cases),
        "member_count": member_count,
        "patient_link": f"/start?clinic={clinic.slug}",
        "qr_payload": f"/start?clinic={clinic.slug}",
    }


@router.post("/clinics/{clinic_id}/plan/checkout-test")
def test_mode_plan_change(
    clinic_id: uuid.UUID,
    payload: ClinicTestPlanRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Update clinic plan in test mode only (no real payment processed)."""
    _require_member(db, clinic_id, current_user, admin_only=True)
    clinic = db.get(Clinic, clinic_id)
    if clinic is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found.")
    clinic.plan = payload.plan
    clinic.monthly_case_limit = PLAN_LIMITS[payload.plan]
    clinic.payment_mode = "test_only"
    db.commit()
    return {
        "clinic_id": str(clinic.id),
        "plan": clinic.plan,
        "monthly_case_limit": clinic.monthly_case_limit,
        "payment_mode": "test_only",
        "notice": "Test mode only. No real payment was charged.",
    }


@router.get("/clinics/{clinic_id}/cases")
def list_clinic_cases_isolated(
    clinic_id: uuid.UUID,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    """Strictly isolated list of consultation IDs and statuses belonging ONLY to this clinic."""
    _require_member(db, clinic_id, current_user, admin_only=False)
    rows = db.scalars(
        select(Consultation).where(Consultation.clinic_id == clinic_id)
    ).all()
    return [
        {
            "id": str(c.id),
            "status": c.status.value,
            "patient_language": c.patient_language,
            "submitted_at": c.submitted_at.isoformat() if c.submitted_at else None,
        }
        for c in rows
    ]


@router.get("/demo/cases")
def demo_mode_cases() -> dict[str, object]:
    """Clearly labelled demo endpoint returning made-up synthetic examples only."""
    return {
        "demo_mode": True,
        "disclaimer": "DEMO MODE — Made-up synthetic data. Not real patients.",
        "cases": [
            {
                "id": "demo-001",
                "language": "mr-IN",
                "original_statement": "उदाहरण: मला दोन दिवसांपासून सौम्य ताप आहे.",
                "translation_en": "Example: I have had a mild fever for two days.",
                "ai_generated": True,
                "status": "submitted",
            },
            {
                "id": "demo-002",
                "language": "hi-IN",
                "original_statement": "उदाहरण: हल्की खांसी है, सांस लेने में कोई दिक्कत नहीं है।",
                "translation_en": "Example: I have a mild cough, no difficulty breathing.",
                "ai_generated": True,
                "status": "reviewed",
            },
        ],
    }
