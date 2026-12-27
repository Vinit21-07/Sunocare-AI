from abc import ABC, abstractmethod
from pathlib import Path
from typing import Literal

from app.providers.stt.base import TranscriptionResult
from app.providers.translate.base import TranslationResult
from app.providers.tts.base import TTSResult

LanguageTask = Literal["stt", "translate", "tts"]


class LanguageProvider(ABC):
    """Unified provider interface for speech-to-text, translation, and text-to-speech."""

    provider_name: str

    @abstractmethod
    def supports(self, language_code: str, task: LanguageTask) -> bool:
        """Return True if this provider supports (language_code, task)."""

    @abstractmethod
    async def transcribe(self, wav_path: Path, language_code: str) -> TranscriptionResult:
        """Transcribe audio in the requested language without silently changing language."""

    @abstractmethod
    async def translate(
        self, text: str, source_lang: str, target_lang: str
    ) -> TranslationResult:
        """Translate text from source_lang to target_lang."""

    @abstractmethod
    async def synthesize(
        self, text: str, language_code: str, pace: float = 1.0
    ) -> TTSResult:
        """Synthesize speech audio bytes in the requested language."""
