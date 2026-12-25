import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

SHORT_TEXT_MAX = 500
LIST_MAX_ITEMS = 10

_INDIAN_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


def _clean_text(value: str | None, max_len: int = SHORT_TEXT_MAX) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > max_len:
        raise ValueError(f"Text must be at most {max_len} characters.")
    return cleaned


class StrictSectionModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AboutYouSection(StrictSectionModel):
    preferred_name: str | None = None
    age_years: int | None = Field(default=None, ge=0, le=120)
    age_group: Literal["child_0_12", "teen_13_17", "adult_18_44", "middle_45_64", "senior_65_plus", "prefer_not_to_say"] | None = None
    sex: Literal["female", "male", "other", "prefer_not_to_say"] | None = None
    weight_kg: float | None = Field(default=None, ge=1, le=350)
    weight_known: bool | None = None
    height_cm: float | None = Field(default=None, ge=30, le=260)
    height_known: bool | None = None
    callback_consent: bool | None = None
    callback_phone: str | None = None

    @field_validator("preferred_name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        return _clean_text(v, 100)

    @field_validator("callback_phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is None:
            return None
        digits = re.sub(r"[\s\-+]", "", v.strip())
        if digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        elif digits.startswith("0") and len(digits) == 11:
            digits = digits[1:]
        if not digits:
            return None
        if not _INDIAN_MOBILE_RE.match(digits):
            raise ValueError("Enter a valid 10-digit Indian mobile number.")
        return digits

    @model_validator(mode="after")
    def validate_explicit_unknown_measurements(self) -> "AboutYouSection":
        if self.weight_known is False and self.weight_kg is not None:
            raise ValueError("Weight cannot have a value when the patient says they do not know it.")
        if self.height_known is False and self.height_cm is not None:
            raise ValueError("Height cannot have a value when the patient says they do not know it.")
        return self


class ProblemDetailsSection(StrictSectionModel):
    onset: Literal["suddenly", "slowly", "not_sure"] | None = None
    started_date_text: str | None = None
    course: Literal["better", "same", "worse", "comes_and_goes", "not_sure"] | None = None
    triggers_relief: str | None = None
    similar_before: Literal["yes", "no", "not_sure"] | None = None
    recent_injury: Literal["yes", "no", "not_sure"] | None = None
    home_contacts_ill: Literal["yes", "no", "not_sure"] | None = None
    fever_measured: Literal["yes", "no", "not_sure"] | None = None

    @field_validator("started_date_text", "triggers_relief")
    @classmethod
    def validate_texts(cls, v: str | None) -> str | None:
        return _clean_text(v, SHORT_TEXT_MAX)


class HealthHistorySection(StrictSectionModel):
    conditions_status: Literal["none", "selected", "not_sure"] | None = None
    conditions: list[str] = Field(default_factory=list, max_length=LIST_MAX_ITEMS)
    conditions_other: str | None = None
    past_surgeries: Literal["yes", "no", "not_sure"] | None = None
    past_surgeries_text: str | None = None
    pregnancy_status: Literal["pregnant", "breastfeeding", "neither", "prefer_not_to_say"] | None = None
    tobacco: Literal["never", "smoke", "chew", "past", "prefer_not_to_say"] | None = None
    alcohol: Literal["never", "sometimes", "regular", "prefer_not_to_say"] | None = None
    family_history_status: Literal["none", "selected", "not_sure"] | None = None
    family_history: list[str] = Field(default_factory=list, max_length=LIST_MAX_ITEMS)
    family_history_other: str | None = None

    @field_validator("conditions_other", "past_surgeries_text", "family_history_other")
    @classmethod
    def validate_texts(cls, v: str | None) -> str | None:
        return _clean_text(v, SHORT_TEXT_MAX)


class MedicineEntry(StrictSectionModel):
    name: str
    dose_text: str | None = None
    frequency: Literal["once_daily", "twice_daily", "three_times_daily", "as_needed", "other"] | None = None
    since_text: str | None = None
    still_taking: Literal["yes", "no", "not_sure"] | None = None
    kind: Literal["medicine", "herbal_supplement"] | None = None
    file_id: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = _clean_text(v, 200)
        if not cleaned:
            raise ValueError("Medicine name cannot be empty.")
        return cleaned

    @field_validator("dose_text", "since_text", "file_id")
    @classmethod
    def validate_optional(cls, v: str | None) -> str | None:
        return _clean_text(v, 200)


class AllergyEntry(StrictSectionModel):
    kind: Literal["medicine", "food", "dust_pollen", "other"] | None = None
    substance: str
    reaction: Literal["rash", "swelling", "breathing_trouble", "vomiting", "other", "not_sure"] | None = None

    @field_validator("substance")
    @classmethod
    def validate_substance(cls, v: str) -> str:
        cleaned = _clean_text(v, 200)
        if not cleaned:
            raise ValueError("Allergy substance cannot be empty.")
        return cleaned


class MedicinesAllergiesSection(StrictSectionModel):
    medicines_status: Literal["none", "taking", "not_sure"] | None = None
    medicines: list[MedicineEntry] = Field(default_factory=list, max_length=LIST_MAX_ITEMS)
    allergies_status: Literal["none", "yes", "not_sure"] | None = None
    allergies: list[AllergyEntry] = Field(default_factory=list, max_length=LIST_MAX_ITEMS)


class ReadingsSection(StrictSectionModel):
    temperature_value: float | None = Field(default=None, ge=25, le=115)
    temperature_unit: Literal["C", "F"] | None = None
    pulse_bpm: int | None = Field(default=None, ge=20, le=300)
    bp_systolic: int | None = Field(default=None, ge=40, le=300)
    bp_diastolic: int | None = Field(default=None, ge=20, le=200)
    spo2_percent: int | None = Field(default=None, ge=30, le=100)
    sugar_value: float | None = Field(default=None, ge=1, le=1500)
    sugar_unit: Literal["mg_dl", "mmol_l"] | None = None
    sugar_timing: Literal["fasting", "after_food", "not_sure"] | None = None
    measured_when: Literal["today", "yesterday", "earlier", "not_measured"] | None = None


class IntakeDetailsPatchRequest(StrictSectionModel):
    """Section-by-section merge payload for PUT /api/intake/details."""

    about_you: AboutYouSection | None = None
    problem_details: ProblemDetailsSection | None = None
    health_history: HealthHistorySection | None = None
    medicines_allergies: MedicinesAllergiesSection | None = None
    readings: ReadingsSection | None = None
