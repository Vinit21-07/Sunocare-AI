from pydantic import BaseModel, field_validator, model_validator

from app.core.languages import get_language, is_selectable


class TranslateRequest(BaseModel):
    """Payload for POST /api/translate."""

    text: str
    source_language: str
    target_language: str

    @field_validator("text")
    @classmethod
    def validate_non_empty(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Text to translate cannot be empty.")
        return value

    @field_validator("source_language", "target_language")
    @classmethod
    def validate_selectable_language(cls, value: str) -> str:
        code = value.strip()
        if get_language(code) is None:
            raise ValueError(f"Unknown language '{code}'.")
        if not is_selectable(code):
            raise ValueError(f"Language '{code}' is not available yet.")
        return code

    @model_validator(mode="after")
    def validate_language_pair(self) -> "TranslateRequest":
        if self.source_language == self.target_language:
            raise ValueError("Source and target languages must be different.")
        if "en-IN" not in (self.source_language, self.target_language):
            raise ValueError("At least one side of the translation must be English (en-IN).")
        return self


class TranslateResponse(BaseModel):
    """Response payload for POST /api/translate."""

    original_text: str
    translated_text: str
    provider: str
    model: str
    ai_generated: bool = True
    warnings: list[str]
