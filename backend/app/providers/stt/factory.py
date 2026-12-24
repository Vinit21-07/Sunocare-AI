from pathlib import Path

from app.core.config import Settings, get_settings
from app.providers.stt.base import (
    ProviderNotConfigured,
    SpeechToTextProvider,
    TranscriptionResult,
)
from app.providers.stt.sarvam import SarvamSTTProvider


class UnconfiguredSTTProvider(SpeechToTextProvider):
    """Fallback provider when AI_PROVIDER=none or API key is missing."""

    provider_name = "none"
    model = "none"

    async def transcribe(
        self,
        wav_path: Path,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        raise ProviderNotConfigured("Speech recognition is not configured on this server.")


def get_stt_provider(settings: Settings | None = None) -> SpeechToTextProvider:
    """Return the configured SpeechToTextProvider or UnconfiguredSTTProvider."""
    cfg = settings or get_settings()
    provider = cfg.AI_PROVIDER.strip().lower()
    if provider == "sarvam" and cfg.SARVAM_API_KEY.strip():
        return SarvamSTTProvider(
            api_key=cfg.SARVAM_API_KEY.strip(),
            model=cfg.SARVAM_STT_MODEL,
            base_url=cfg.SARVAM_BASE_URL,
        )
    return UnconfiguredSTTProvider()
