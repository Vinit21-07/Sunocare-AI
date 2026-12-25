import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api.translate import get_translation_provider_dep
from app.core.config import Settings, get_settings
from app.main import app
from app.providers.translate.base import (
    TranslationAuthError,
    TranslationNotConfigured,
    TranslationProvider,
    TranslationProviderError,
    TranslationQuotaError,
    TranslationRateLimited,
    TranslationResult,
    TranslationTimeout,
    TranslationUnavailable,
)
from app.providers.translate.sarvam import (
    SarvamTranslationProvider,
    detect_translation_warnings,
    split_into_sentence_chunks,
)


class FakeTranslationProvider(TranslationProvider):
    """Test-only fake translation provider."""

    provider_name = "fake"
    model = "fake-translate-v1"

    def __init__(
        self,
        translated_text: str = "I have had a fever for 3 days.",
        warnings: list[str] | None = None,
        raise_exc: TranslationProviderError | None = None,
    ) -> None:
        self._translated_text = translated_text
        self._warnings = warnings or []
        self._raise_exc = raise_exc

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
    ) -> TranslationResult:
        if self._raise_exc is not None:
            raise self._raise_exc
        warnings = list(self._warnings)
        warnings.extend(detect_translation_warnings(text, self._translated_text, 1))
        # Deduplicate preserving order
        deduped = list(dict.fromkeys(warnings))
        return TranslationResult(
            translated_text=self._translated_text,
            provider=self.provider_name,
            model=self.model,
            source_lang=source_lang,
            target_lang=target_lang,
            chunks=1,
            warnings=deduped,
        )


def _register_user(client: TestClient, email: str, role: str = "patient") -> None:
    if role == "patient":
        res = client.post("/api/guest/start", json={"language": "mr-IN"})
        assert res.status_code == 201
        return
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Translate Tester",
            "email": email,
            "password": "Password123",
            "role": role,
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def test_translate_requires_auth_and_ai_status_reports_translation_configured(
    client: TestClient,
) -> None:
    unauth = client.post(
        "/api/translate",
        json={"text": "Hello", "source_language": "en-IN", "target_language": "mr-IN"},
    )
    assert unauth.status_code == 401

    _register_user(client, "tr.status@example.com")
    app.dependency_overrides[get_settings] = lambda: Settings(AI_PROVIDER="none", SARVAM_API_KEY="")
    try:
        status_off = client.get("/api/ai/status").json()
        assert status_off["translation_configured"] is False
    finally:
        app.dependency_overrides.pop(get_settings, None)

    app.dependency_overrides[get_settings] = lambda: Settings(
        AI_PROVIDER="sarvam", SARVAM_API_KEY="sk_dummy"
    )
    try:
        status_on = client.get("/api/ai/status").json()
        assert status_on["translation_configured"] is True
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_translate_success_number_warning_and_no_text_in_logs(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _register_user(client, "tr.ok@example.com", role="doctor")
    secret_input = "Take 500 mg twice daily for 5 days."

    app.dependency_overrides[get_translation_provider_dep] = lambda: FakeTranslationProvider(
        translated_text="Take 500 mg twice daily."  # missing '5' -> numbers_may_have_changed
    )
    try:
        with caplog.at_level(logging.INFO):
            res = client.post(
                "/api/translate",
                json={
                    "text": secret_input,
                    "source_language": "en-IN",
                    "target_language": "mr-IN",
                },
            )
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)

    assert res.status_code == 200
    body = res.json()
    assert body["original_text"] == secret_input
    assert body["ai_generated"] is True
    assert "numbers_may_have_changed" in body["warnings"]
    assert secret_input not in caplog.text


def test_translate_validation_rules(client: TestClient) -> None:
    _register_user(client, "tr.val@example.com")
    app.dependency_overrides[get_translation_provider_dep] = lambda: FakeTranslationProvider()
    try:
        # Empty text
        assert (
            client.post(
                "/api/translate",
                json={"text": "   ", "source_language": "mr-IN", "target_language": "en-IN"},
            ).status_code
            == 422
        )

        # Same language
        assert (
            client.post(
                "/api/translate",
                json={"text": "Hello", "source_language": "en-IN", "target_language": "en-IN"},
            ).status_code
            == 422
        )

        # Any supported Sarvam source-target pair is accepted, not just pairs involving English.
        response = client.post(
            "/api/translate",
            json={"text": "नमस्कार", "source_language": "mr-IN", "target_language": "hi-IN"},
        )
        assert response.status_code == 200
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)

    # Too long (> 4000 chars)
    assert (
        client.post(
            "/api/translate",
            json={
                "text": "a" * 4001,
                "source_language": "en-IN",
                "target_language": "mr-IN",
            },
        ).status_code
        == 422
    )


def test_translate_not_configured_error_mapping_and_rate_limit(client: TestClient) -> None:
    _register_user(client, "tr.err@example.com")
    fake_secret = "sk_secret_translate_key"
    app.dependency_overrides[get_settings] = lambda: Settings(
        AI_PROVIDER="sarvam", SARVAM_API_KEY=fake_secret
    )

    cases = [
        (TranslationNotConfigured(), 503, "ai_not_configured"),
        (TranslationQuotaError(), 503, "ai_quota_exceeded"),
        (TranslationRateLimited(), 429, "ai_rate_limited"),
        (TranslationTimeout(), 504, "ai_timeout"),
        (TranslationAuthError(), 502, "ai_unavailable"),
        (TranslationUnavailable(), 502, "ai_unavailable"),
    ]
    try:
        for exc, expected_status, expected_code in cases:
            app.dependency_overrides[get_translation_provider_dep] = (
                lambda e=exc: FakeTranslationProvider(raise_exc=e)
            )
            res = client.post(
                "/api/translate",
                json={"text": "Hello", "source_language": "en-IN", "target_language": "mr-IN"},
            )
            assert res.status_code == expected_status
            assert res.json()["code"] == expected_code
            assert fake_secret not in res.text
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)
        app.dependency_overrides.pop(get_settings, None)

    # Rate limit after 20 requests
    from app.core.rate_limit import translate_rate_limiter

    translate_rate_limiter.clear_all()
    app.dependency_overrides[get_translation_provider_dep] = lambda: FakeTranslationProvider()
    try:
        for _ in range(20):
            r = client.post(
                "/api/translate",
                json={"text": "Hello", "source_language": "en-IN", "target_language": "mr-IN"},
            )
            assert r.status_code == 200
        blocked = client.post(
            "/api/translate",
            json={"text": "Hello", "source_language": "en-IN", "target_language": "mr-IN"},
        )
        assert blocked.status_code == 429
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)


def test_sentence_chunking_never_cuts_sentences_in_half() -> None:
    s1 = "First sentence is here."
    s2 = "Second sentence is also here."
    s3 = "Third sentence finishes it."
    chunks = split_into_sentence_chunks(f"{s1} {s2} {s3}", max_chunk_chars=55)
    assert chunks == [f"{s1} {s2}", s3]


def test_sarvam_translation_adapter_chunking_and_mock_transport() -> None:
    import asyncio
    import json

    calls: list[dict[str, object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert str(request.url) == "https://api.sarvam.ai/translate"
        assert request.headers["api-subscription-key"] == "sk_mock_tr"
        body = json.loads(request.content.decode("utf-8"))
        calls.append(body)
        return httpx.Response(200, json={"translated_text": f"TR({body['input'][:10]})"})

    adapter = SarvamTranslationProvider(
        api_key="sk_mock_tr",
        model="mayura:v1",  # 90% of 1000 = 900 chars
        transport=httpx.MockTransport(handler),
    )

    long_text = ("This is a short clinical sentence. " * 35).strip()  # > 900 chars
    result = asyncio.run(adapter.translate(long_text, "en-IN", "mr-IN"))

    assert len(calls) >= 2
    assert result.chunks == len(calls)
    assert "long_text_split" in result.warnings
    assert calls[0]["model"] == "mayura:v1"
    assert calls[0]["source_language_code"] == "en-IN"
    assert calls[0]["target_language_code"] == "mr-IN"
