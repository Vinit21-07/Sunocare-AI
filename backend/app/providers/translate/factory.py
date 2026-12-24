from app.core.config import Settings, get_settings
from app.providers.translate.base import (
    TranslationNotConfigured,
    TranslationProvider,
    TranslationResult,
)
from app.providers.translate.sarvam import SarvamTranslationProvider


class NotConfiguredTranslationProvider(TranslationProvider):
    """Fallback provider when translation is not configured or API key is missing."""

    provider_name = "none"
    model = "none"

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
    ) -> TranslationResult:
        raise TranslationNotConfigured("Translation is not configured on this server.")


def get_translation_provider(settings: Settings | None = None) -> TranslationProvider:
    """Return the configured TranslationProvider or NotConfiguredTranslationProvider."""
    cfg = settings or get_settings()
    provider = (cfg.TRANSLATION_PROVIDER or cfg.AI_PROVIDER).strip().lower()
    if provider == "sarvam" and cfg.SARVAM_API_KEY.strip():
        return SarvamTranslationProvider(
            api_key=cfg.SARVAM_API_KEY.strip(),
            model=cfg.SARVAM_TRANSLATE_MODEL,
            base_url=cfg.SARVAM_BASE_URL,
        )
    return NotConfiguredTranslationProvider()
