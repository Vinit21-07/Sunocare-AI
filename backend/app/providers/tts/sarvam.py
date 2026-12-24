"""Sarvam AI Text-to-Speech REST adapter.

API probe results (confirmed 2026-12-23 against live endpoint):
- Correct request field name: "target_language_code"  (NOT "language_code")
- Working model:              "bulbul:v3"             (bulbul:v2 is deprecated)
- Speaker "shubh" is valid for bulbul:v3
- Response shape: {"request_id": "...", "audios": ["<base64 WAV string>"]}
- Devanagari text requires the matching target_language_code (en-IN text must use en-IN, etc.)

See docs/AI_PROVIDERS.md for the full TTS findings entry.
"""

import base64
import time

import httpx

from app.providers.tts.base import (
    AudioResult,
    TTSAuthError,
    TTSLanguageUnsupported,
    TTSProvider,
    TTSProviderError,
    TTSQuotaError,
    TTSRateLimited,
    TTSTimeout,
    TTSUnavailable,
)

# Confirmed correct field name from live API probe.
_LANGUAGE_FIELD = "target_language_code"


class SarvamTTSProvider(TTSProvider):
    """Sarvam AI Text-to-Speech REST adapter (POST /text-to-speech)."""

    provider_name = "sarvam"
    _SAMPLE_RATE = 24000

    def __init__(
        self,
        api_key: str,
        model: str = "bulbul:v3",
        speaker: str = "shubh",
        base_url: str = "https://api.sarvam.ai",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self.model = model
        self._speaker = speaker
        self._base_url = base_url.rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def synthesize(
        self,
        text: str,
        language: str,
        pace: float = 1.0,
    ) -> AudioResult:
        """POST to Sarvam /text-to-speech, decode the first base64 WAV audio item."""
        url = f"{self._base_url}/text-to-speech"
        headers = {
            "api-subscription-key": self._api_key,
            "Content-Type": "application/json",
        }
        payload = {
            _LANGUAGE_FIELD: language,
            "text": text,
            "model": self.model,
            "speaker": self._speaker,
            "pace": float(pace),
            "speech_sample_rate": self._SAMPLE_RATE,
        }

        start = time.monotonic()
        last_exc: Exception | None = None

        async with httpx.AsyncClient(
            timeout=self._timeout_seconds,
            transport=self._transport,
        ) as client:
            for attempt in range(2):
                try:
                    response = await client.post(url, headers=headers, json=payload)
                except httpx.TimeoutException:
                    last_exc = TTSTimeout("TTS request timed out.")
                    if attempt == 0:
                        continue
                    raise last_exc from None
                except httpx.HTTPError:
                    last_exc = TTSUnavailable("Could not reach TTS service.")
                    if attempt == 0:
                        continue
                    raise last_exc from None

                if response.status_code in (401, 403):
                    raise TTSAuthError("TTS credentials rejected.")
                if response.status_code == 402:
                    raise TTSQuotaError("TTS billing quota exhausted.")
                if response.status_code == 429:
                    raise TTSRateLimited("TTS rate limit reached.")
                if response.status_code == 400 or response.status_code == 422:
                    # Distinguish language-unsupported from other bad requests
                    try:
                        msg = str(response.json()).lower()
                    except Exception:
                        msg = ""
                    if "language" in msg or "script" in msg or "character" in msg:
                        raise TTSLanguageUnsupported(
                            "Language or script is not supported by TTS provider."
                        )
                    raise TTSUnavailable(
                        f"TTS provider rejected the request (HTTP {response.status_code})."
                    )
                if response.status_code >= 500:
                    last_exc = TTSUnavailable(
                        f"TTS service error (HTTP {response.status_code})."
                    )
                    if attempt == 0:
                        continue
                    raise last_exc
                if response.status_code >= 400:
                    raise TTSUnavailable(
                        f"TTS request failed (HTTP {response.status_code})."
                    )

                # Success
                try:
                    body = response.json()
                    audios: list[str] = body.get("audios") or []
                    if not audios:
                        raise TTSUnavailable("TTS provider returned empty audio list.")
                    wav_bytes = base64.b64decode(audios[0])
                except (KeyError, ValueError, Exception) as exc:
                    raise TTSUnavailable("TTS provider returned unexpected response format.") from exc

                latency_ms = int((time.monotonic() - start) * 1000)  # noqa: F841 — available for callers
                return AudioResult(
                    audio_bytes=wav_bytes,
                    mime="audio/wav",
                    provider=self.provider_name,
                    model=self.model,
                    sample_rate_hz=self._SAMPLE_RATE,
                    request_id=body.get("request_id"),
                )

        if last_exc is not None:
            raise last_exc
        raise TTSUnavailable("TTS synthesis failed.")
