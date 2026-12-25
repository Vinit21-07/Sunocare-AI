"""Backend tests for POST /api/tts and the TTS provider layer.

Uses a FakeTTSProvider injected via app.dependency_overrides — no live API calls.
Checks: success returns WAV bytes, empty text, too long, unsupported language,
pace clamping, not-configured 503, unauthenticated 401, rate limit, error mapping,
no text content in log output, /api/ai/status tts fields, GET /api/languages cap_tts.
"""
import logging
from typing import AsyncGenerator

import pytest
from fastapi.testclient import TestClient

from app.api.tts import get_tts_provider_dep
from app.core.rate_limit import tts_rate_limiter
from app.main import app
from app.providers.tts.base import (
    AudioResult,
    TTSAuthError,
    TTSLanguageUnsupported,
    TTSNotConfigured,
    TTSProvider,
    TTSQuotaError,
    TTSRateLimited,
    TTSTimeout,
    TTSUnavailable,
)


# ---------------------------------------------------------------------------
# FakeTTSProvider — usable in tests only, never presented as real AI output
# ---------------------------------------------------------------------------

_MINIMAL_WAV = (
    b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00"
    b"\x00]\x00\x00\x00]\x00\x00\x01\x00\x08\x00data\x00\x00\x00\x00"
)


class FakeTTSProvider(TTSProvider):
    """In-test-only stub that returns a minimal WAV header."""

    provider_name = "fake"
    model = "fake-v1"

    def __init__(self, raise_exc: Exception | None = None, recorded_paces: list | None = None) -> None:
        self._raise = raise_exc
        self._paces = recorded_paces if recorded_paces is not None else []

    async def synthesize(self, text: str, language: str, pace: float = 1.0) -> AudioResult:
        self._paces.append(pace)
        if self._raise is not None:
            raise self._raise
        return AudioResult(
            audio_bytes=_MINIMAL_WAV,
            mime="audio/wav",
            provider=self.provider_name,
            model=self.model,
            sample_rate_hz=24000,
            request_id="fake-req-001",
        )


def _override(provider: TTSProvider):
    """Return a FastAPI dependency override for get_tts_provider_dep."""
    def _dep():
        return provider
    return _dep


def _start_guest(client: TestClient, lang: str = "en-IN") -> None:
    assert client.post("/api/guest/start", json={"language": lang}).status_code == 201


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

def test_tts_unauthenticated_returns_401(client: TestClient) -> None:
    """POST /api/tts requires authentication — no session gives 401."""
    res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
    assert res.status_code == 401


def test_tts_success_returns_wav_bytes(client: TestClient) -> None:
    """Configured TTS returns audio/wav bytes with correct safety headers."""
    _start_guest(client)
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello, how are you?", "language": "en-IN"})
        assert res.status_code == 200
        assert res.headers["content-type"].startswith("audio/wav")
        assert res.headers["cache-control"] == "no-store"
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.headers["x-ai-generated"] == "true"
        assert res.content == _MINIMAL_WAV
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_empty_text_422(client: TestClient) -> None:
    """Empty or whitespace-only text must be rejected with 422."""
    _start_guest(client)
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        for bad in ["", "   "]:
            res = client.post("/api/tts", json={"text": bad, "language": "en-IN"})
            assert res.status_code == 422, f"Expected 422 for text={bad!r}"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_text_too_long_422(client: TestClient) -> None:
    """Text exceeding TTS_MAX_CHARS is rejected."""
    _start_guest(client)
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        # Default TTS_MAX_CHARS = 1500; send 1501 chars
        res = client.post("/api/tts", json={"text": "a" * 1501, "language": "en-IN"})
        assert res.status_code == 422
        body = res.json()
        assert body.get("code") == "tts_text_too_long"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_unsupported_language_422(client: TestClient) -> None:
    """Language without cap_tts=True is rejected before the provider is called."""
    _start_guest(client)
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello", "language": "sat-IN"})
        assert res.status_code == 422
        body = res.json()
        assert body.get("code") == "tts_language_unsupported"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_pace_clamped_between_0_75_and_1_25(client: TestClient) -> None:
    """Pace values outside [0.75, 1.25] are clamped before reaching the provider."""
    _start_guest(client)
    recorded: list[float] = []
    fake = FakeTTSProvider(recorded_paces=recorded)
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        # pace=0.1 → clamped to 0.75
        client.post("/api/tts", json={"text": "Hello", "language": "en-IN", "pace": 0.1})
        assert abs(recorded[-1] - 0.75) < 0.001, f"Expected 0.75, got {recorded[-1]}"

        # pace=5.0 → clamped to 1.25
        client.post("/api/tts", json={"text": "Hello", "language": "en-IN", "pace": 5.0})
        assert abs(recorded[-1] - 1.25) < 0.001, f"Expected 1.25, got {recorded[-1]}"

        # pace=1.0 → unchanged
        client.post("/api/tts", json={"text": "Hello", "language": "en-IN", "pace": 1.0})
        assert abs(recorded[-1] - 1.0) < 0.001, f"Expected 1.0, got {recorded[-1]}"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_not_configured_returns_503(client: TestClient) -> None:
    """TTSNotConfigured maps to HTTP 503 with code=ai_not_configured."""
    _start_guest(client)
    fake = FakeTTSProvider(raise_exc=TTSNotConfigured("not set"))
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
        assert res.status_code == 503
        assert res.json()["code"] == "ai_not_configured"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_provider_rate_limited_returns_429(client: TestClient) -> None:
    """TTSRateLimited from provider maps to 429."""
    _start_guest(client)
    fake = FakeTTSProvider(raise_exc=TTSRateLimited("too many"))
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
        assert res.status_code == 429
        assert res.json()["code"] == "ai_rate_limited"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_quota_error_returns_503(client: TestClient) -> None:
    """TTSQuotaError maps to 503."""
    _start_guest(client)
    fake = FakeTTSProvider(raise_exc=TTSQuotaError("quota"))
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
        assert res.status_code == 503
        assert res.json()["code"] == "ai_quota_exceeded"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_timeout_returns_504(client: TestClient) -> None:
    """TTSTimeout maps to 504."""
    _start_guest(client)
    fake = FakeTTSProvider(raise_exc=TTSTimeout("timeout"))
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
        assert res.status_code == 504
        assert res.json()["code"] == "ai_timeout"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_unavailable_returns_502(client: TestClient) -> None:
    """TTSUnavailable and TTSAuthError both map to 502."""
    _start_guest(client)
    for exc in [TTSUnavailable("down"), TTSAuthError("auth")]:
        fake = FakeTTSProvider(raise_exc=exc)
        app.dependency_overrides[get_tts_provider_dep] = _override(fake)
        try:
            res = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
            assert res.status_code == 502
            assert res.json()["code"] == "ai_unavailable"
        finally:
            app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_provider_language_unsupported_returns_422(client: TestClient) -> None:
    """TTSLanguageUnsupported from the provider maps to 422 with tts_language_unsupported."""
    _start_guest(client)
    fake = FakeTTSProvider(raise_exc=TTSLanguageUnsupported("script"))
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        # mr-IN has cap_tts=True so passes the language gate; provider raises
        res = client.post("/api/tts", json={"text": "नमस्ते", "language": "mr-IN"})
        assert res.status_code == 422
        assert res.json()["code"] == "tts_language_unsupported"
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_per_user_rate_limit_429_after_20(client: TestClient) -> None:
    """After 20 successful requests in the window the 21st returns 429."""
    _start_guest(client)
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    tts_rate_limiter.clear_all()
    try:
        for i in range(20):
            r = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
            assert r.status_code == 200, f"Request {i + 1} failed: {r.status_code}"
        limited = client.post("/api/tts", json={"text": "Hello", "language": "en-IN"})
        assert limited.status_code == 429
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)
        tts_rate_limiter.clear_all()


def test_tts_no_text_in_logs(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    """Log output for a TTS request must not contain the input text."""
    _start_guest(client)
    sensitive_text = "Sensitive patient complaint — MUST NOT appear in logs"
    fake = FakeTTSProvider()
    app.dependency_overrides[get_tts_provider_dep] = _override(fake)
    try:
        with caplog.at_level(logging.DEBUG, logger="app.api.tts"):
            client.post("/api/tts", json={"text": sensitive_text, "language": "en-IN"})
        for record in caplog.records:
            assert sensitive_text not in record.getMessage(), (
                f"Sensitive text found in log: {record.getMessage()!r}"
            )
    finally:
        app.dependency_overrides.pop(get_tts_provider_dep, None)


def test_tts_readback_confirm_records_timestamp(client: TestClient) -> None:
    """POST /api/tts/readback-confirm stores readback_confirmed_at on the open draft."""
    _start_guest(client)
    # Create a draft
    client.post("/api/intake/draft", json={"patient_language": "en-IN"})
    res = client.post("/api/tts/readback-confirm", json={"confirmed": True})
    assert res.status_code == 200
    assert "readback_confirmed_at" in res.json()
    assert res.json()["readback_confirmed_at"] is not None


def test_ai_status_includes_tts_fields(client: TestClient) -> None:
    """GET /api/ai/status returns tts_configured and tts block."""
    _start_guest(client)
    res = client.get("/api/ai/status")
    assert res.status_code == 200
    body = res.json()
    assert "tts_configured" in body
    assert "tts" in body
    tts = body["tts"]
    assert "available" in tts
    assert "languages" in tts
    assert isinstance(tts["languages"], list)


def test_languages_endpoint_includes_cap_tts(client: TestClient) -> None:
    """GET /api/languages returns cap_tts=True for mr-IN, hi-IN, en-IN; False for others."""
    res = client.get("/api/languages")
    assert res.status_code == 200
    langs = {item["code"]: item for item in res.json()}
    for code in ("mr-IN", "hi-IN", "en-IN"):
        assert langs[code]["cap_tts"] is True, f"{code} should have cap_tts=True"
    assert langs["ta-IN"]["cap_tts"] is False
    assert langs["bn-IN"]["cap_tts"] is False


def test_sarvam_tts_live_auth_smoke(client: TestClient) -> None:
    """Live smoke test: if AI_PROVIDER=sarvam is set and key is valid, en-IN returns WAV bytes.
    Skipped automatically when TTS is not configured."""
    from app.core.config import get_settings
    settings = get_settings()
    if not settings.tts_configured:
        pytest.skip("TTS not configured — skipping live smoke test")

    _start_guest(client)
    res = client.post(
        "/api/tts",
        json={"text": "Hello, this is a test.", "language": "en-IN", "pace": 1.0},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("audio/wav")
    assert len(res.content) > 1000  # real WAV should be much larger than the stub
