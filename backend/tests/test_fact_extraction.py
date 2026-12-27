import asyncio

import httpx

from app.core.config import Settings
from app.services.fact_extraction_service import (
    extract_patient_facts,
    translation_safety_warnings,
    validate_extracted_facts,
)


def test_facts_reject_non_literal_quotes_invalid_categories_and_inferences() -> None:
    original = "I have a headache for 2 days. I am not taking medicine."
    raw = {
        "facts": [
            {"category": "symptom", "value": "headache", "quote": "I have a headache"},
            {"category": "duration", "value": "2 days", "quote": "for 2 days"},
            {"category": "diagnosis", "value": "migraine", "quote": "headache"},
            {"category": "medicines", "value": "none", "quote": "I do not take medicine"},
        ]
    }
    assert validate_extracted_facts(raw, original) == [
        {"category": "symptom", "value": "headache", "quote": "I have a headache"},
        {"category": "duration", "value": "2 days", "quote": "for 2 days"},
    ]


def test_translation_safety_warnings_for_number_and_negation_changes() -> None:
    assert translation_safety_warnings("No fever for 2 days", "Fever for 3 days") == [
        "numbers_may_have_changed",
        "negation_may_have_changed",
    ]
    assert translation_safety_warnings("बुखार २ दिन", "बुखार २ दिन") == []


def test_extraction_failure_returns_empty_without_fake_output() -> None:
    async def run() -> None:
        def fail(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(503)

        settings = Settings(AI_PROVIDER="sarvam", SARVAM_API_KEY="test-key")
        result = await extract_patient_facts(
            "I have a headache", settings, transport=httpx.MockTransport(fail)
        )
        assert result == []

    asyncio.run(run())


def test_extraction_calls_sarvam_chat_completions_and_validates_quotes() -> None:
    async def run() -> None:
        requests: list[httpx.Request] = []

        def respond(request: httpx.Request) -> httpx.Response:
            requests.append(request)
            return httpx.Response(
                200,
                json={
                    "choices": [{"message": {"content": '{"facts":[{"category":"symptom","value":"headache","quote":"headache"},{"category":"duration","value":"2 days","quote":"tomorrow"}]}'}}]
                },
            )

        settings = Settings(AI_PROVIDER="sarvam", SARVAM_API_KEY="test-key")
        facts = await extract_patient_facts(
            "headache for 2 days", settings, transport=httpx.MockTransport(respond)
        )
        assert len(requests) == 1
        assert str(requests[0].url).endswith("/v2/chat/completions")
        assert facts == [{"category": "symptom", "value": "headache", "quote": "headache"}]

    asyncio.run(run())
