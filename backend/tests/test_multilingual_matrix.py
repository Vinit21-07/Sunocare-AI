import asyncio
import base64
import json
import wave
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest

from app.core.config import Settings
from app.core.languages import LANGUAGES
from app.providers.bhashini import BhashiniLanguageProvider, SarvamUnifiedProvider
from app.providers.resilience import CircuitBreaker, CircuitOpenError, call_with_fallback
from app.providers.translate.sarvam import detect_translation_warnings
from app.services.capability_service import (
    build_capability_matrix,
    compute_translation_cache_hash,
    get_cached_translation,
    purge_expired_translation_cache,
    store_cached_translation,
)
from app.providers.translate.base import TranslationResult


def test_bhashini_pipeline_discovery_and_compute_contracts(tmp_path: Path) -> None:
    """Bhashini adapter discovers serviceIds from ULCA pipeline config and uses raw Authorization header."""
    calls: list[tuple[str, dict, dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        headers = dict(request.headers)
        body = json.loads(request.content)
        calls.append((str(request.url), headers, body))

        if "getModelsPipeline" in str(request.url):
            assert headers["userid"] == "test-user"
            assert headers["ulcaapikey"] == "test-ulca-key"
            return httpx.Response(
                200,
                json={
                    "pipelineInferenceAPIEndPoint": {
                        "callbackUrl": "https://dhruva-api.bhashini.gov.in/services/inference/pipeline",
                        "inferenceApiKey": {"name": "Authorization", "value": "dhruva-secret-key"},
                    },
                    "pipelineResponseConfig": [
                        {
                            "taskType": "asr",
                            "config": [{"serviceId": "asr-hi", "language": {"sourceLanguage": "hi"}}],
                        },
                        {
                            "taskType": "translation",
                            "config": [
                                {
                                    "serviceId": "tr-hi-en",
                                    "language": {"sourceLanguage": "hi", "targetLanguage": "en"},
                                }
                            ],
                        },
                        {
                            "taskType": "tts",
                            "config": [{"serviceId": "tts-hi", "language": {"sourceLanguage": "hi"}}],
                        },
                    ],
                },
            )

        # Compute call must send raw Authorization without 'Bearer '
        assert headers["authorization"] == "dhruva-secret-key"
        assert not headers["authorization"].startswith("Bearer ")
        task_type = body["pipelineTasks"][0]["taskType"]
        if task_type == "asr":
            return httpx.Response(200, json={"pipelineResponse": [{"output": [{"source": "मुझे बुखार है"}]}]})
        if task_type == "translation":
            return httpx.Response(200, json={"pipelineResponse": [{"output": [{"target": "I have fever"}]}]})
        wav = b"RIFF\x24\x00\x00\x00WAVEfmt "
        return httpx.Response(200, json={"pipelineResponse": [{"audio": [{"audioContent": base64.b64encode(wav).decode()}]}]})

    provider = BhashiniLanguageProvider(
        "test-user",
        "test-ulca-key",
        transport=httpx.MockTransport(handler),
    )

    discovered = asyncio.run(provider.discover_capabilities())
    assert ("asr", "hi") in discovered
    assert ("translation", "hi->en") in discovered
    assert ("tts", "hi") in discovered
    assert provider.supports("hi-IN", "stt") is True
    assert provider.supports("hi-IN", "translate") is True
    assert provider.supports("hi-IN", "tts") is True
    assert provider.supports("ta-IN", "tts") is False

    wav_path = tmp_path / "sample.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(b"\0\0" * 160)

    stt_res = asyncio.run(provider.transcribe(wav_path, "hi-IN"))
    assert stt_res.transcript == "मुझे बुखार है"
    assert stt_res.language_code == "hi-IN"

    tr_res = asyncio.run(provider.translate("मुझे बुखार है", "hi-IN", "en-IN"))
    assert tr_res.translated_text == "I have fever"

    tts_res = asyncio.run(provider.synthesize("नमस्ते", "hi-IN"))
    assert tts_res.audio_bytes.startswith(b"RIFF")


def test_circuit_breaker_and_fallback_between_providers() -> None:
    """Fallback tries primary with limited retry, opens circuit after threshold, and uses secondary."""
    breaker = CircuitBreaker(failure_threshold=2, cooldown_seconds=60.0)
    calls: list[str] = []

    async def failing_primary() -> str:
        calls.append("primary")
        raise TimeoutError("timed out")

    async def healthy_secondary() -> str:
        calls.append("secondary")
        return "ok-from-bhashini"

    res1 = asyncio.run(
        call_with_fallback(
            "translate",
            [("sarvam", failing_primary), ("bhashini", healthy_secondary)],
            breaker=breaker,
            transient_exceptions=(TimeoutError,),
            max_retries_per_provider=1,
        )
    )
    assert res1 == "ok-from-bhashini"
    assert calls == ["primary", "primary", "secondary"]

    # Second call opens circuit after 2nd failure; third call skips primary immediately
    calls.clear()
    res2 = asyncio.run(
        call_with_fallback(
            "translate",
            [("sarvam", failing_primary), ("bhashini", healthy_secondary)],
            breaker=breaker,
            transient_exceptions=(TimeoutError,),
            max_retries_per_provider=1,
        )
    )
    assert res2 == "ok-from-bhashini"
    assert breaker.is_open("sarvam", "translate") is True

    calls.clear()
    res3 = asyncio.run(
        call_with_fallback(
            "translate",
            [("sarvam", failing_primary), ("bhashini", healthy_secondary)],
            breaker=breaker,
            transient_exceptions=(TimeoutError,),
            max_retries_per_provider=1,
        )
    )
    assert res3 == "ok-from-bhashini"
    assert calls == ["secondary"]


def test_negation_and_number_warnings() -> None:
    """Warnings trigger deterministically when numbers or negations change."""
    w_num = detect_translation_warnings("Take 2 tablets", "Take tablets", 1)
    assert "numbers_may_have_changed" in w_num

    w_neg_dropped = detect_translation_warnings("मुझे बुखार नहीं है", "I have fever", 1)
    assert "negations_may_have_changed" in w_neg_dropped

    w_neg_kept = detect_translation_warnings("मुझे बुखार नहीं है", "I do not have fever", 1)
    assert "negations_may_have_changed" not in w_neg_kept


def test_capability_matrix_covers_all_23_languages_and_3_tasks_as_beta() -> None:
    """Capability matrix covers 23 languages x 3 tasks (69 entries) and marks all Beta until reviewed."""
    settings = Settings()
    rows = build_capability_matrix(settings)
    assert len(rows) == 23 * 3
    assert {r["language_code"] for r in rows} == {e.code for e in LANGUAGES}
    assert {r["task"] for r in rows} == {"stt", "translate", "tts"}
    assert all(r["verification_status"] == "beta" for r in rows)

    sarvam = SarvamUnifiedProvider("test-key")
    for entry in LANGUAGES:
        assert sarvam.supports(entry.code, "stt") == entry.cap_stt
        assert sarvam.supports(entry.code, "translate") == entry.cap_translate
        assert sarvam.supports(entry.code, "tts") == entry.cap_tts


def test_translation_cache_hash_and_retention_expiry(db_session) -> None:
    """Translation cache stores by SHA-256 hash and purges after retention expiry."""
    h1 = compute_translation_cache_hash("Hello", "en-IN", "hi-IN", "sarvam-translate:v1")
    h2 = compute_translation_cache_hash("Hello", "en-IN", "mr-IN", "sarvam-translate:v1")
    assert h1 != h2 and len(h1) == 64

    res = TranslationResult(
        translated_text="नमस्ते",
        provider="sarvam",
        model="sarvam-translate:v1",
        source_lang="en-IN",
        target_lang="hi-IN",
        chunks=1,
        warnings=[],
    )
    store_cached_translation(
        db_session,
        text="Hello",
        source_language="en-IN",
        target_language="hi-IN",
        result=res,
        retention_hours=72,
    )
    hit = get_cached_translation(
        db_session,
        text="Hello",
        source_language="en-IN",
        target_language="hi-IN",
        model="sarvam-translate:v1",
    )
    assert hit is not None
    assert hit.translated_text == "नमस्ते"

    # Expire and purge
    from app.models.language_capability import TranslationCache
    row = db_session.query(TranslationCache).filter_by(cache_hash=h1).one()
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()

    assert purge_expired_translation_cache(db_session) >= 1
    assert (
        get_cached_translation(
            db_session,
            text="Hello",
            source_language="en-IN",
            target_language="hi-IN",
            model="sarvam-translate:v1",
        )
        is None
    )
