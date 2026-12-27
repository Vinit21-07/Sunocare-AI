"""Fail-closed extraction of explicitly stated patient facts."""

import json
import re
from typing import Any

import httpx
from pydantic import BaseModel, ConfigDict, ValidationError

from app.core.config import Settings, get_settings

ALLOWED_CATEGORIES = {"symptom", "duration", "negation", "medicines", "allergies"}
FACTS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "facts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "category": {"type": "string", "enum": sorted(ALLOWED_CATEGORIES)},
                    "value": {"type": "string"},
                    "quote": {"type": "string"},
                },
                "required": ["category", "value", "quote"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["facts"],
    "additionalProperties": False,
}


class _Fact(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: str
    value: str
    quote: str


class _Facts(BaseModel):
    model_config = ConfigDict(extra="forbid")
    facts: list[_Fact]


def validate_extracted_facts(raw: Any, original_transcript: str) -> list[dict[str, str]]:
    """Keep only facts from allowed categories with literal non-empty source quotes."""
    try:
        parsed = _Facts.model_validate(raw)
    except (ValidationError, TypeError, ValueError):
        return []

    accepted: list[dict[str, str]] = []
    seen: set[tuple[str, str, str]] = set()
    for item in parsed.facts:
        category = item.category.strip().lower()
        value = item.value.strip()
        quote = item.quote.strip()
        key = (category, value, quote)
        if category not in ALLOWED_CATEGORIES or not value or not quote:
            continue
        if quote not in original_transcript or key in seen:
            continue
        seen.add(key)
        accepted.append({"category": category, "value": value, "quote": quote})
    return accepted


def translation_safety_warnings(source_text: str, translated_text: str | None) -> list[str]:
    """Flag digit/number or English negation token changes without judging meaning."""
    if not translated_text:
        return []
    warnings: list[str] = []
    digits = str.maketrans("०१२३४५६७८९", "0123456789")
    number_re = re.compile(r"\d+(?:[.,]\d+)?")
    source_numbers = sorted(number_re.findall(source_text.translate(digits)))
    target_numbers = sorted(number_re.findall(translated_text.translate(digits)))
    if source_numbers != target_numbers:
        warnings.append("numbers_may_have_changed")
    negation_re = re.compile(r"\b(?:no|not|never|without)\b", re.IGNORECASE)
    source_negations = len(negation_re.findall(source_text))
    target_negations = len(negation_re.findall(translated_text))
    if source_negations > 0 and target_negations == 0:
        warnings.append("negation_may_have_changed")
    return warnings


async def extract_patient_facts(
    transcript: str,
    settings: Settings | None = None,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[dict[str, str]]:
    """Extract source-cited facts with Sarvam Chat Completions; fail closed to []."""
    cfg = settings or get_settings()
    if not transcript.strip() or not cfg.SARVAM_API_KEY.strip() or cfg.AI_PROVIDER.strip().lower() != "sarvam":
        return []
    try:
        async with httpx.AsyncClient(timeout=20.0, transport=transport) as client:
            response = await client.post(
                f"{cfg.SARVAM_BASE_URL.rstrip('/')}/v2/chat/completions",
                headers={"api-subscription-key": cfg.SARVAM_API_KEY.strip()},
                json={
                    "model": cfg.SARVAM_LLM_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Extract only facts explicitly stated in the patient transcript. "
                                "Allowed categories: symptom, duration, negation, medicines, allergies. "
                                "Use short values and copy an exact, contiguous quote from the transcript. "
                                "Do not infer, diagnose, recommend treatment, or interpret attachments. "
                                "Return an empty facts array when unsure."
                            ),
                        },
                        {"role": "user", "content": transcript},
                    ],
                    "temperature": 0,
                    "response_format": {
                        "type": "json_schema",
                        "json_schema": {"name": "patient_facts", "strict": True, "schema": FACTS_SCHEMA},
                    },
                },
            )
            response.raise_for_status()
            payload = response.json()
            content = payload["choices"][0]["message"]["content"]
            if isinstance(content, str):
                content = json.loads(content)
            return validate_extracted_facts(content, transcript)
    except Exception:
        return []
