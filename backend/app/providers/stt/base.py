from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path


class ProviderError(Exception):
    """Base exception for all AI provider errors."""


class ProviderNotConfigured(ProviderError):
    """Raised when the AI provider is not configured or missing credentials."""


class ProviderAuthError(ProviderError):
    """Raised when the upstream provider rejects API credentials."""


class ProviderRateLimited(ProviderError):
    """Raised when the upstream provider throttles requests (HTTP 429)."""


class ProviderTimeout(ProviderError):
    """Raised when the upstream provider request times out."""


class ProviderBadAudio(ProviderError):
    """Raised when the upstream provider rejects the audio payload (HTTP 400/422)."""


class ProviderUnavailable(ProviderError):
    """Raised when the upstream provider is unavailable (HTTP 5xx or network error)."""


@dataclass(frozen=True)
class TranscriptionResult:
    """Normalized response from any Speech-to-Text provider."""

    transcript: str
    language_code: str | None
    provider_name: str
    model: str
    request_id: str | None
    latency_ms: int


class SpeechToTextProvider(ABC):
    """Swappable interface for Speech-to-Text providers."""

    provider_name: str
    model: str

    @abstractmethod
    async def transcribe(
        self,
        wav_path: Path,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        """Transcribe a 16 kHz mono WAV file into text."""
