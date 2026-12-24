from app.core.config import Settings, get_settings
from app.providers.tts.base import AudioResult, TTSNotConfigured, TTSProvider
from app.providers.tts.sarvam import SarvamTTSProvider


class NotConfiguredTTSProvider(TTSProvider):
    """Fallback provider when AI_PROVIDER=none or TTS key is missing."""

    provider_name = "none"
    model = "none"

    async def synthesize(
        self,
        text: str,
        language: str,
        pace: float = 1.0,
    ) -> AudioResult:
        raise TTSNotConfigured("Text-to-speech is not configured on this server.")


def get_tts_provider(settings: Settings | None = None) -> TTSProvider:
    """Return the configured TTSProvider or NotConfiguredTTSProvider."""
    cfg = settings or get_settings()
    provider = cfg.AI_PROVIDER.strip().lower()
    if provider == "sarvam" and cfg.SARVAM_API_KEY.strip():
        return SarvamTTSProvider(
            api_key=cfg.SARVAM_API_KEY.strip(),
            model=cfg.SARVAM_TTS_MODEL,
            speaker=cfg.SARVAM_TTS_SPEAKER,
            base_url=cfg.SARVAM_BASE_URL,
        )
    return NotConfiguredTTSProvider()
