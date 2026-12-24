from abc import ABC, abstractmethod
from dataclasses import dataclass, field


class TranslationProviderError(Exception):
    """Base exception for translation provider errors."""


class TranslationNotConfigured(TranslationProviderError):
    """Raised when translation provider is not configured or missing credentials."""


class TranslationAuthError(TranslationProviderError):
    """Raised when upstream provider rejects credentials."""


class TranslationRateLimited(TranslationProviderError):
    """Raised when upstream provider returns HTTP 429."""


class TranslationQuotaError(TranslationProviderError):
    """Raised when upstream provider reports billing/quota exhaustion (HTTP 402/403 quota)."""


class TranslationTimeout(TranslationProviderError):
    """Raised when upstream translation request times out."""


class TranslationUnavailable(TranslationProviderError):
    """Raised when upstream translation service returns 5xx or network error."""


@dataclass(frozen=True)
class TranslationResult:
    """Normalized response from any TranslationProvider."""

    translated_text: str
    provider: str
    model: str
    source_lang: str
    target_lang: str
    chunks: int
    warnings: list[str] = field(default_factory=list)


class TranslationProvider(ABC):
    """Swappable interface for text translation providers."""

    provider_name: str
    model: str

    @abstractmethod
    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
    ) -> TranslationResult:
        """Translate text from source_lang to target_lang (BCP-47 codes)."""
