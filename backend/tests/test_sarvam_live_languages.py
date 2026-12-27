"""Opt-in live Sarvam smoke tests; no provider output is mocked or synthesized."""

import asyncio
import os
import tempfile
import wave
from pathlib import Path

import pytest

from app.core.languages import LANGUAGES, has_stt, has_translation, has_tts
from app.providers.stt.sarvam import SarvamSTTProvider
from app.providers.translate.sarvam import SarvamTranslationProvider
from app.providers.tts.sarvam import SarvamTTSProvider

API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
BASE_URL = os.getenv("SARVAM_BASE_URL", "https://api.sarvam.ai")
pytestmark = pytest.mark.skipif(not API_KEY, reason="Set SARVAM_API_KEY to run real Sarvam live tests.")


def _silence_wav(path: Path) -> None:
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(16000)
        wav.writeframes(b"\x00\x00" * 16000)


@pytest.mark.parametrize("entry", [entry for entry in LANGUAGES if has_stt(entry.code)], ids=lambda entry: entry.code)
def test_live_sarvam_stt_accepts_each_language_code(entry) -> None:
    provider = SarvamSTTProvider(API_KEY, base_url=BASE_URL, timeout_seconds=60)
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "silence.wav"
        _silence_wav(path)
        result = asyncio.run(provider.transcribe(path, language_code=entry.code))
    assert result.provider_name == "sarvam"
    assert result.language_code in {entry.code, None}
    assert isinstance(result.transcript, str)


@pytest.mark.parametrize("entry", [entry for entry in LANGUAGES if has_translation(entry.code)], ids=lambda entry: entry.code)
def test_live_sarvam_translation_accepts_each_language(entry) -> None:
    provider = SarvamTranslationProvider(API_KEY, base_url=BASE_URL, timeout_seconds=60)
    target = entry.code
    source = "hi-IN" if target == "en-IN" else "en-IN"
    input_text = "रोगी को हल्का सिरदर्द है।" if source == "hi-IN" else "The patient has a mild headache."
    result = asyncio.run(provider.translate(input_text, source, target))
    assert result.provider == "sarvam"
    assert result.target_lang == target
    assert result.translated_text.strip()


@pytest.mark.parametrize("entry", [entry for entry in LANGUAGES if has_tts(entry.code)], ids=lambda entry: entry.code)
def test_live_sarvam_tts_returns_audio_for_supported_languages(entry) -> None:
    provider = SarvamTTSProvider(API_KEY, base_url=BASE_URL, timeout_seconds=60)
    result = asyncio.run(provider.synthesize("Hello. This is a short speech test.", entry.code))
    assert result.provider == "sarvam"
    assert result.mime == "audio/wav"
    assert result.audio_bytes.startswith(b"RIFF")
