from abc import ABC, abstractmethod
from dataclasses import dataclass


class TTSProviderError(Exception):
    """Base exception for all TTS provider errors."""


class TTSNotConfigured(TTSProviderError):
    """Raised when TTS provider is not configured or missing credentials."""


class TTSAuthError(TTSProviderError):
    """Raised when upstream provider rejects API credentials."""


class TTSRateLimited(TTSProviderError):
    """Raised when upstream provider throttles requests (HTTP 429)."""


class TTSQuotaError(TTSProviderError):
    """Raised when upstream provider reports billing/quota exhaustion."""


class TTSTimeout(TTSProviderError):
    """Raised when the upstream TTS request times out."""


class TTSUnavailable(TTSProviderError):
    """Raised when upstream TTS service returns 5xx or network error."""


class TTSLanguageUnsupported(TTSProviderError):
    """Raised when the requested language is not supported by the provider."""


@dataclass(frozen=True)
class AudioResult:
    """Normalized response from any TTSProvider."""

    audio_bytes: bytes
    mime: str                # e.g. "audio/wav"
    provider: str
    model: str
    sample_rate_hz: int
    request_id: str | None


class TTSProvider(ABC):
    """Swappable interface for Text-to-Speech providers."""

    provider_name: str
    model: str

    @abstractmethod
    async def synthesize(
        self,
        text: str,
        language: str,
        pace: float = 1.0,
    ) -> AudioResult:
        """Convert text to speech. Returns raw audio bytes, mime type, and metadata."""
