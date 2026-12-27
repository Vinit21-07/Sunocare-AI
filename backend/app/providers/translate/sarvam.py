import re
from typing import Final

import httpx

from app.core.languages import has_translation
from app.providers.translate.base import (
    TranslationAuthError,
    TranslationProvider,
    TranslationQuotaError,
    TranslationRateLimited,
    TranslationResult,
    TranslationTimeout,
    TranslationUnavailable,
)

MODEL_CHAR_LIMITS: Final[dict[str, int]] = {
    "sarvam-translate:v1": 2000,
    "mayura:v1": 1000,
}

# Split on sentence-ending punctuation (ASCII ., !, ? and Devanagari danda ।, ॥) followed by whitespace.
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?।॥])\s+")
_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
_NUMBER_TOKEN_RE = re.compile(r"\d+(?:[.,]\d+)?")

_NEGATION_EN_RE = re.compile(
    r"\b(?:no|not|never|none|neither|nor|without|don't|doesn't|didn't|can't|cannot|won't|isn't|aren't|wasn't|weren't)\b",
    re.IGNORECASE,
)
_NEGATION_INDIC_TOKENS: Final[tuple[str, ...]] = (
    "नहीं", "नाही", "नको", "ना", "न", "मत", "बिना", "नाहीत", "नसणे", "कधीही नाही",
    "না", "নয়", "নেই", "ના", "નથી", "இல்லை", "లేదు", "కాదు", "ഇല്ല", "अल्‍ल", "नहि", "نہیں", "نه",
)


def has_negation_marker(text: str) -> bool:
    """Detect common English or Indic negation markers for deterministic safety checks."""
    if _NEGATION_EN_RE.search(text):
        return True
    lowered = text.lower()
    return any(tok in lowered for tok in _NEGATION_INDIC_TOKENS)


def split_into_sentence_chunks(text: str, max_chunk_chars: int) -> list[str]:
    """Group whole sentences into chunks <= max_chunk_chars without cutting a sentence in half."""
    cleaned = text.strip()
    if len(cleaned) <= max_chunk_chars:
        return [cleaned]

    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned) if s.strip()]
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        if not current:
            current = sentence
        elif len(current) + 1 + len(sentence) <= max_chunk_chars:
            current = f"{current} {sentence}"
        else:
            chunks.append(current)
            current = sentence

    if current:
        chunks.append(current)

    return chunks


def extract_number_tokens(text: str) -> list[str]:
    """Extract normalized ASCII number tokens (converting Devanagari digits to ASCII)."""
    normalized = text.translate(_DEVANAGARI_DIGITS)
    return _NUMBER_TOKEN_RE.findall(normalized)


def detect_translation_warnings(
    source_text: str,
    translated_text: str,
    chunks_count: int,
) -> list[str]:
    """Run deterministic safety checks on translated output."""
    warnings: list[str] = []
    if chunks_count > 1:
        warnings.append("long_text_split")

    source_numbers = extract_number_tokens(source_text)
    if source_numbers:
        target_numbers = set(extract_number_tokens(translated_text))
        if any(num not in target_numbers for num in source_numbers):
            warnings.append("numbers_may_have_changed")

    if has_negation_marker(source_text) != has_negation_marker(translated_text):
        warnings.append("negations_may_have_changed")

    return warnings


class SarvamTranslationProvider(TranslationProvider):
    """Sarvam AI REST translation adapter (POST /translate)."""

    provider_name = "sarvam"

    def __init__(
        self,
        api_key: str,
        model: str = "sarvam-translate:v1",
        base_url: str = "https://api.sarvam.ai",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if model not in MODEL_CHAR_LIMITS:
            raise ValueError(
                f"Unsupported SARVAM_TRANSLATE_MODEL '{model}'. "
                f"Allowed: {', '.join(MODEL_CHAR_LIMITS)}"
            )
        self._api_key = api_key
        self.model = model
        self._base_url = base_url.rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._transport = transport
        self._max_chunk_chars = int(MODEL_CHAR_LIMITS[model] * 0.9)

    async def _translate_chunk(
        self,
        client: httpx.AsyncClient,
        chunk: str,
        source_lang: str,
        target_lang: str,
    ) -> str:
        url = f"{self._base_url}/translate"
        headers = {"api-subscription-key": self._api_key}
        payload = {
            "input": chunk,
            "source_language_code": source_lang,
            "target_language_code": target_lang,
            "model": self.model,
        }

        try:
            response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException:
            raise TranslationTimeout("Translation request timed out.") from None
        except httpx.HTTPError:
            raise TranslationUnavailable("Could not reach translation service.") from None

        if response.status_code == 402:
            raise TranslationQuotaError("Translation service quota exceeded.")
        if response.status_code in (401, 403):
            raise TranslationAuthError("Translation credentials were rejected.")
        if response.status_code == 429:
            raise TranslationRateLimited("Translation rate limit reached.")
        if response.status_code >= 400:
            raise TranslationUnavailable(
                f"Translation service error (HTTP {response.status_code})."
            )

        data = response.json()
        return str(data.get("translated_text") or "")

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
    ) -> TranslationResult:
        """Translate text using sentence-based chunking and deterministic number checks."""
        if not has_translation(source_lang) or not has_translation(target_lang):
            raise TranslationUnavailable("Translation is not available for this language.")
        chunks = split_into_sentence_chunks(text, self._max_chunk_chars)
        translated_parts: list[str] = []

        async with httpx.AsyncClient(
            timeout=self._timeout_seconds,
            transport=self._transport,
        ) as client:
            for chunk in chunks:
                translated_parts.append(
                    await self._translate_chunk(client, chunk, source_lang, target_lang)
                )

        translated_text = " ".join(part.strip() for part in translated_parts if part.strip())
        warnings = detect_translation_warnings(text, translated_text, len(chunks))

        return TranslationResult(
            translated_text=translated_text,
            provider=self.provider_name,
            model=self.model,
            source_lang=source_lang,
            target_lang=target_lang,
            chunks=len(chunks),
            warnings=warnings,
        )
