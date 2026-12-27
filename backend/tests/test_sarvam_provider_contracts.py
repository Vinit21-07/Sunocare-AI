import asyncio
import base64
import json
import wave
from pathlib import Path

import httpx

from app.core.languages import LANGUAGES, has_stt, has_translation, has_tts
from app.providers.stt.sarvam import SarvamSTTProvider
from app.providers.translate.sarvam import SarvamTranslationProvider
from app.providers.tts.sarvam import SarvamTTSProvider


def test_stt_sends_documented_model_and_each_language_code(tmp_path: Path) -> None:
    wav_path = tmp_path / "audio.wav"
    with wave.open(str(wav_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(16000)
        wav.writeframes(b"\0\0" * 160)

    for entry in LANGUAGES:
        if not has_stt(entry.code):
            continue
        captured = {}

        def handler(request: httpx.Request) -> httpx.Response:
            captured["form"] = request.content.decode("latin1")
            return httpx.Response(200, json={"transcript": "live adapter response", "language_code": entry.code})

        provider = SarvamSTTProvider("test-key", transport=httpx.MockTransport(handler))
        result = asyncio.run(provider.transcribe(wav_path, entry.code))
        assert result.language_code == entry.code
        assert "saaras:v4" in captured["form"]
        assert f"language_code\"\r\n\r\n{entry.code}" in captured["form"]


def test_translation_provider_posts_all_supported_language_pairs() -> None:
    for entry in LANGUAGES:
        if not has_translation(entry.code):
            continue
        source = "hi-IN" if entry.code == "en-IN" else "en-IN"
        request_body = {}

        def handler(request: httpx.Request) -> httpx.Response:
            request_body.update(json.loads(request.content))
            return httpx.Response(200, json={"translated_text": "translated adapter response"})

        provider = SarvamTranslationProvider("test-key", transport=httpx.MockTransport(handler))
        result = asyncio.run(provider.translate("A short test.", source, entry.code))
        assert result.target_lang == entry.code
        assert request_body["source_language_code"] == source
        assert request_body["target_language_code"] == entry.code


def test_tts_provider_posts_only_documented_bulbul_languages() -> None:
    wav = b"RIFF\x24\x00\x00\x00WAVEfmt "
    for entry in LANGUAGES:
        if not has_tts(entry.code):
            continue
        request_body = {}

        def handler(request: httpx.Request) -> httpx.Response:
            request_body.update(json.loads(request.content))
            return httpx.Response(200, json={"audios": [base64.b64encode(wav).decode()], "request_id": "contract"})

        provider = SarvamTTSProvider("test-key", transport=httpx.MockTransport(handler))
        result = asyncio.run(provider.synthesize("Short test.", entry.code))
        assert result.audio_bytes == wav
        assert request_body["target_language_code"] == entry.code
        assert request_body["model"] == "bulbul:v3"
