import io
import logging
import math
import os
import struct
import tempfile
import wave
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api.audio import get_stt_provider_dep
from app.core.config import Settings, get_settings
from app.main import app
from app.models.audio_segment_receipt import AudioSegmentReceipt
from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.providers.stt.base import (
    ProviderAuthError,
    ProviderBadAudio,
    ProviderError,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    SpeechToTextProvider,
    TranscriptionResult,
)
from app.providers.stt.sarvam import SarvamSTTProvider


class FakeSTTProvider(SpeechToTextProvider):
    """Test-only fake STT provider (never used in production code)."""

    provider_name = "fake"
    model = "fake-stt-v1"

    def __init__(self, transcript: str = "मला ताप आहे", raise_exc: ProviderError | None = None):
        self._transcript = transcript
        self._raise_exc = raise_exc

    async def transcribe(
        self,
        wav_path: Path,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        if self._raise_exc is not None:
            raise self._raise_exc
        assert wav_path.exists()
        return TranscriptionResult(
            transcript=self._transcript,
            language_code=language_code,
            provider_name=self.provider_name,
            model=self.model,
            request_id="fake_req_123",
            latency_ms=42,
        )


def _generate_wav_bytes(duration_seconds: float = 0.6, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(int(sample_rate * duration_seconds)):
            sample = int(8000 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def _register_and_set_language(
    client: TestClient,
    email: str,
    role: str = "patient",
    preferred_language: str | None = "mr-IN",
) -> None:
    if role == "patient":
        res = client.post(
            "/api/guest/start",
            json={"language": preferred_language} if preferred_language else {},
        )
        assert res.status_code == 201
        return
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "STT Test User",
            "email": email,
            "password": "Password123",
            "role": role,
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def _remaining_temp_files() -> list[Path]:
    return list(Path(tempfile.gettempdir()).glob("sunocare_*"))


def test_audio_limits_and_ai_status(client: TestClient) -> None:
    assert client.get("/api/audio/limits").status_code == 401
    assert client.get("/api/ai/status").status_code == 401

    _register_and_set_language(client, "limits.doc@example.com", role="doctor")
    assert client.get("/api/audio/limits").status_code == 403
    status_doc = client.get("/api/ai/status")
    assert status_doc.status_code == 200

    client.post("/api/auth/logout")
    _register_and_set_language(client, "limits.pat@example.com", role="patient")

    limits_res = client.get("/api/audio/limits")
    assert limits_res.status_code == 200
    assert limits_res.json()["max_seconds"] == 28
    assert limits_res.json()["max_bytes"] == 10485760

    app.dependency_overrides[get_settings] = lambda: Settings(AI_PROVIDER="none", SARVAM_API_KEY="")
    try:
        unconf = client.get("/api/ai/status").json()
        assert unconf["stt"] == {"available": False, "provider": None, "model": None}
    finally:
        app.dependency_overrides.pop(get_settings, None)

    app.dependency_overrides[get_settings] = lambda: Settings(
        AI_PROVIDER="sarvam", SARVAM_API_KEY="sk_test_dummy", SARVAM_STT_MODEL="saaras:v4"
    )
    try:
        conf = client.get("/api/ai/status").json()
        assert conf["stt"] == {"available": True, "provider": "sarvam", "model": "saaras:v4"}
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_transcribe_auth_profile_and_validation_guards(client: TestClient) -> None:
    wav = _generate_wav_bytes(0.5)
    assert (
        client.post("/api/audio/transcribe", files={"audio": ("a.wav", wav, "audio/wav")}).status_code
        == 401
    )

    _register_and_set_language(client, "stt.doc@example.com", role="doctor")
    doctor_no_case = client.post("/api/audio/transcribe", files={"audio": ("a.wav", wav, "audio/wav")})
    assert doctor_no_case.status_code == 422
    assert doctor_no_case.json()["code"] == "consultation_required"

    client.post("/api/auth/logout")
    _register_and_set_language(client, "stt.nolang@example.com", role="patient", preferred_language=None)
    no_lang = client.post("/api/audio/transcribe", files={"audio": ("a.wav", wav, "audio/wav")})
    assert no_lang.status_code == 409
    assert no_lang.json()["code"] == "missing_preferred_language"

    # Non-audio rejected
    _register_and_set_language(client, "stt.bad@example.com", role="patient", preferred_language="mr-IN")
    bad_file = client.post(
        "/api/audio/transcribe",
        files={"audio": ("fake.webm", b"not audio", "audio/webm")},
    )
    assert bad_file.status_code == 422
    assert _remaining_temp_files() == []


def test_transcribe_success_empty_and_no_transcript_in_logs(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _register_and_set_language(client, "stt.ok@example.com", role="patient", preferred_language="mr-IN")
    wav = _generate_wav_bytes(0.5)
    secret_phrase = "SECRET_PATIENT_TRANSCRIPT_TEXT"

    app.dependency_overrides[get_stt_provider_dep] = lambda: FakeSTTProvider(transcript=secret_phrase)
    try:
        with caplog.at_level(logging.INFO):
            res = client.post(
                "/api/audio/transcribe",
                files={"audio": ("speech.wav", wav, "audio/wav")},
            )
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)

    assert res.status_code == 200
    body = res.json()
    assert body["transcript"] == secret_phrase
    assert body["empty"] is False
    assert body["language_code"] == "mr-IN"
    assert body["provider"] == "fake"
    assert body["ai_generated"] is True
    assert _remaining_temp_files() == []
    assert secret_phrase not in caplog.text

    # Empty transcript
    app.dependency_overrides[get_stt_provider_dep] = lambda: FakeSTTProvider(transcript="   ")
    try:
        res_empty = client.post(
            "/api/audio/transcribe",
            files={"audio": ("speech.wav", wav, "audio/wav")},
        )
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)

    assert res_empty.status_code == 200
    assert res_empty.json()["transcript"] == ""
    assert res_empty.json()["empty"] is True


def test_transcribe_error_mapping_and_never_leaks_api_key(client: TestClient) -> None:
    _register_and_set_language(client, "stt.err@example.com", role="patient", preferred_language="hi-IN")
    wav = _generate_wav_bytes(0.4)
    fake_secret = "sk_secret_should_never_leak"

    app.dependency_overrides[get_settings] = lambda: Settings(
        AI_PROVIDER="sarvam", SARVAM_API_KEY=fake_secret
    )
    cases = [
        (ProviderNotConfigured(), 503, "ai_not_configured"),
        (ProviderAuthError(), 502, "ai_credentials_rejected"),
        (ProviderRateLimited(), 429, "ai_rate_limited"),
        (ProviderTimeout(), 504, "ai_timeout"),
        (ProviderBadAudio(), 422, "ai_bad_audio"),
        (ProviderUnavailable(), 502, "ai_unavailable"),
    ]

    try:
        for exc, expected_status, expected_code in cases:
            app.dependency_overrides[get_stt_provider_dep] = lambda e=exc: FakeSTTProvider(raise_exc=e)
            res = client.post(
                "/api/audio/transcribe",
                files={"audio": ("speech.wav", wav, "audio/wav")},
            )
            assert res.status_code == expected_status
            assert res.json()["code"] == expected_code
            assert fake_secret not in res.text
            assert _remaining_temp_files() == []
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)
        app.dependency_overrides.pop(get_settings, None)


def test_transcribe_rate_limit_429_after_40_requests(client: TestClient) -> None:
    _register_and_set_language(client, "stt.rl@example.com", role="patient", preferred_language="en-IN")
    wav = _generate_wav_bytes(0.3)

    app.dependency_overrides[get_stt_provider_dep] = lambda: FakeSTTProvider(transcript="hello")
    try:
        for _ in range(40):
            r = client.post(
                "/api/audio/transcribe",
                files={"audio": ("s.wav", wav, "audio/wav")},
            )
            assert r.status_code == 200

        blocked = client.post(
            "/api/audio/transcribe",
            files={"audio": ("s.wav", wav, "audio/wav")},
        )
        assert blocked.status_code == 429
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)


def test_transcribe_session_cap_counts_per_consultation_before_provider(
    client: TestClient,
    db_session: Session,
) -> None:
    _register_and_set_language(client, "stt.cap@example.com", role="patient", preferred_language="en-IN")
    assert client.post("/api/intake/draft", json={"patient_language": "en-IN"}).status_code == 200
    patient_id = client.get("/api/auth/me").json()["id"]
    consultation = db_session.scalar(
        select(Consultation).where(
            Consultation.patient_id == patient_id,
            Consultation.status == ConsultationStatus.DRAFT,
        )
    )
    assert consultation is not None
    consultation.audio_segment_seconds = 60
    db_session.commit()
    wav = _generate_wav_bytes(0.5)
    provider_calls: list[bool] = []

    class CountingProvider(FakeSTTProvider):
        async def transcribe(self, wav_path: Path, language_code: str | None = None) -> TranscriptionResult:
            provider_calls.append(True)
            return await super().transcribe(wav_path, language_code)

    app.dependency_overrides[get_settings] = lambda: Settings(AUDIO_SESSION_MAX_MINUTES=1)
    app.dependency_overrides[get_stt_provider_dep] = lambda: CountingProvider()
    try:
        response = client.post(
            "/api/audio/transcribe",
            files={"audio": ("segment.wav", wav, "audio/wav")},
            data={"session_id": "cap_session", "seq": "0", "language": "en-IN"},
        )
    finally:
        app.dependency_overrides.pop(get_settings, None)
        app.dependency_overrides.pop(get_stt_provider_dep, None)

    assert response.status_code == 429
    assert response.json()["code"] == "session_limit_reached"
    assert provider_calls == []


def test_transcribe_segment_sequence_is_idempotent_and_stores_no_audio(
    client: TestClient,
    db_session: Session,
) -> None:
    _register_and_set_language(client, "stt.idempotent@example.com", role="patient", preferred_language="en-IN")
    assert client.post("/api/intake/draft", json={"patient_language": "en-IN"}).status_code == 200
    wav = _generate_wav_bytes(0.5)
    provider_calls: list[bool] = []

    class CountingProvider(FakeSTTProvider):
        async def transcribe(self, wav_path: Path, language_code: str | None = None) -> TranscriptionResult:
            provider_calls.append(True)
            return await super().transcribe(wav_path, language_code)

    app.dependency_overrides[get_stt_provider_dep] = lambda: CountingProvider(transcript="segment words")
    try:
        payload = {
            "files": {"audio": ("segment.wav", wav, "audio/wav")},
            "data": {"session_id": "stable-session", "seq": "4", "language": "en-IN"},
        }
        first = client.post("/api/audio/transcribe", **payload)
        duplicate = client.post("/api/audio/transcribe", **payload)
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)

    assert first.status_code == 200
    assert duplicate.status_code == 200
    assert duplicate.json()["transcript"] == "segment words"
    assert duplicate.json()["provider"] == "cached"
    assert len(provider_calls) == 1
    consultation = db_session.scalar(
        select(Consultation).where(Consultation.status == ConsultationStatus.DRAFT)
    )
    assert consultation is not None
    assert consultation.audio_segment_seconds == 1
    receipt = db_session.scalar(select(AudioSegmentReceipt).where(AudioSegmentReceipt.seq == 4))
    assert receipt is not None and receipt.transcript == "segment words"
    assert db_session.scalar(select(func.count(ConsultationFile.id))) == 0
    assert _remaining_temp_files() == []


def test_doctor_dictation_requires_claimed_case_and_uses_selected_language(client: TestClient) -> None:
    _register_and_set_language(client, "stt.doctor-patient@example.com", role="patient", preferred_language="en-IN")
    draft = client.post(
        "/api/intake/draft",
        json={"patient_language": "en-IN", "consent_accepted": True, "transcript_original": "Test case."},
    )
    assert draft.status_code == 200
    submitted = client.post("/api/intake/submit")
    assert submitted.status_code == 200
    consultation_id = submitted.json()["id"]

    client.post("/api/auth/logout")
    _register_and_set_language(client, "stt.dictating-doctor@example.com", role="doctor")
    wav = _generate_wav_bytes(0.5)
    payload = {
        "files": {"audio": ("part.wav", wav, "audio/wav")},
        "data": {
            "consultation_id": consultation_id,
            "language": "hi-IN",
            "session_id": "doctor-session",
            "seq": "0",
        },
    }
    unclaimed = client.post("/api/audio/transcribe", **payload)
    assert unclaimed.status_code == 404
    assert client.post(f"/api/doctor/consultations/{consultation_id}/claim").status_code == 200

    app.dependency_overrides[get_stt_provider_dep] = lambda: FakeSTTProvider(transcript="doctor dictation")
    try:
        transcribed = client.post("/api/audio/transcribe", **payload)
    finally:
        app.dependency_overrides.pop(get_stt_provider_dep, None)
    assert transcribed.status_code == 200
    assert transcribed.json()["transcript"] == "doctor dictation"
    assert transcribed.json()["language_code"] == "hi-IN"

    client.post("/api/auth/logout")
    _register_and_set_language(client, "stt.other-doctor@example.com", role="doctor")
    cross_doctor = client.post("/api/audio/transcribe", **payload)
    assert cross_doctor.status_code == 404


def test_sarvam_adapter_mock_transport_request_and_retries(tmp_path: Path) -> None:
    """Adapter unit test with MockTransport (verifies HTTP contract, NOT recognition quality)."""
    import asyncio

    wav_file = tmp_path / "sample.wav"
    wav_file.write_bytes(_generate_wav_bytes(0.3))

    captured_requests: list[httpx.Request] = []
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        captured_requests.append(request)
        if attempts == 1:
            return httpx.Response(503, json={"error": "temporary"})
        return httpx.Response(
            200,
            json={
                "request_id": "20261222_abc",
                "transcript": "मला ताप आहे",
                "language_code": "mr-IN",
            },
        )

    adapter = SarvamSTTProvider(
        api_key="sk_mock_key",
        model="saaras:v4",
        base_url="https://api.sarvam.ai",
        transport=httpx.MockTransport(handler),
    )
    result = asyncio.run(adapter.transcribe(wav_file, language_code="mr-IN"))

    assert attempts == 2
    req = captured_requests[0]
    assert str(req.url) == "https://api.sarvam.ai/speech-to-text"
    assert req.headers["api-subscription-key"] == "sk_mock_key"
    body_bytes = req.content
    assert b'name="model"' in body_bytes and b"saaras:v4" in body_bytes
    assert b'name="mode"' in body_bytes and b"transcribe" in body_bytes
    assert b'name="language_code"' in body_bytes and b"mr-IN" in body_bytes
    assert result.transcript == "मला ताप आहे"
    assert result.request_id == "20261222_abc"


def test_sarvam_adapter_error_mapping_and_timeout_retry(tmp_path: Path) -> None:
    """Adapter unit test verifying error mapping and single timeout retry."""
    import asyncio

    wav_file = tmp_path / "sample.wav"
    wav_file.write_bytes(_generate_wav_bytes(0.3))

    for status_code, exc_cls in [
        (401, ProviderAuthError),
        (429, ProviderRateLimited),
        (400, ProviderBadAudio),
    ]:
        adapter = SarvamSTTProvider(
            api_key="sk_mock_key",
            transport=httpx.MockTransport(lambda _r, sc=status_code: httpx.Response(sc)),
        )
        with pytest.raises(exc_cls):
            asyncio.run(adapter.transcribe(wav_file, language_code="mr-IN"))

    timeout_attempts = 0

    def timeout_handler(_req: httpx.Request) -> httpx.Response:
        nonlocal timeout_attempts
        timeout_attempts += 1
        raise httpx.ReadTimeout("timed out")

    timeout_adapter = SarvamSTTProvider(
        api_key="sk_mock_key",
        transport=httpx.MockTransport(timeout_handler),
    )
    with pytest.raises(ProviderTimeout):
        asyncio.run(timeout_adapter.transcribe(wav_file, language_code="mr-IN"))
    assert timeout_attempts == 2


@pytest.mark.live
def test_sarvam_live_auth_smoke(tmp_path: Path) -> None:
    """Optional live smoke test: skipped unless SARVAM_API_KEY is set."""
    import asyncio

    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        pytest.skip("SARVAM_API_KEY not set")

    wav_file = tmp_path / "tone.wav"
    wav_file.write_bytes(_generate_wav_bytes(0.5))
    adapter = SarvamSTTProvider(api_key=api_key, model="saaras:v4")
    result = asyncio.run(adapter.transcribe(wav_file, language_code="mr-IN"))
    assert result.provider_name == "sarvam"
    assert isinstance(result.transcript, str)
