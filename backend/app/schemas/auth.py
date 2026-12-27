import re
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

from app.models.user import UserRole


class RegisterRequest(BaseModel):
    """Payload for creating a new patient or doctor account."""

    full_name: str
    email: EmailStr
    password: str
    role: UserRole
    accepted_terms: bool
    remember: bool = True
    invite_code: str | None = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2 or len(cleaned) > 100:
            raise ValueError("Full name must be between 2 and 100 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < 10:
            raise ValueError("Password must be at least 10 characters long.")
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Password must contain at least one letter and one number.")
        return value

    @field_validator("role")
    @classmethod
    def validate_doctor_only_registration(cls, value: UserRole) -> UserRole:
        if value != UserRole.DOCTOR:
            raise ValueError(
                "Patients do not need an account. Use the guest flow to describe your symptoms."
            )
        return value

    @field_validator("accepted_terms")
    @classmethod
    def validate_terms(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("You must accept the prototype disclaimer to register.")
        return value


class LoginRequest(BaseModel):
    """Payload for signing in with email and password."""

    email: EmailStr
    password: str
    remember: bool = True

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ChangePasswordRequest(BaseModel):
    """Payload for changing an authenticated doctor's password."""

    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        if len(value) < 10:
            raise ValueError("Password must be at least 10 characters long.")
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Password must contain at least one letter and one number.")
        return value


class UserResponse(BaseModel):
    """Public user representation returned to the client (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    email: str | None = None
    role: UserRole
    is_guest: bool = False
    is_verified: bool = True
    access_code: str | None = None
    speaking_language: str | None = None
    interface_language: str | None = None
