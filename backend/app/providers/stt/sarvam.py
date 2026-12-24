import time
from pathlib import Path

import httpx

from app.providers.stt.base import (
    ProviderAuthError,
    ProviderBadAudio,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    SpeechToTextProvider,
    TranscriptionResult,
)


class SarvamSTTProvider(SpeechToTextProvider):
    """Sarvam AI Speech-to-Text REST adapter (POST /speech-to-text)."""

    provider_name = "sarvam"

    def __init__(
        self,
        api_key: str,
        model: str = "saaras:v4",
        base_url: str = "https://api.sarvam.ai",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self.model = model
        self._base_url = base_url.rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def transcribe(
        self,
        wav_path: Path,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        """Send 16 kHz mono WAV to Sarvam STT with mode='transcribe' and 1 retry on 5xx/timeout."""
        url = f"{self._base_url}/speech-to-text"
        headers = {"api-subscription-key": self._api_key}
        form_data: dict[str, str] = {
            "model": self.model,
            "mode": "transcribe",
        }
        if language_code:
            form_data["language_code"] = language_code

        wav_bytes = wav_path.read_bytes()
        start_time = time.monotonic()

        last_exc: Exception | None = None
        async with httpx.AsyncClient(
            timeout=self._timeout_seconds,
            transport=self._transport,
        ) as client:
            for attempt in range(2):
                try:
                    response = await client.post(
                        url,
                        headers=headers,
                        data=form_data,
                        files={"file": ("audio.wav", wav_bytes, "audio/wav")},
                    )
                except httpx.TimeoutException:
                    last_exc = ProviderTimeout("Speech recognition request timed out.")
                    if attempt == 0:
                        continue
                    raise last_exc from None
                except httpx.HTTPError:
                    last_exc = ProviderUnavailable("Could not reach speech recognition service.")
                    if attempt == 0:
                        continue
                    raise last_exc from None

                if response.status_code in (401, 403):
                    raise ProviderAuthError("Speech recognition credentials were rejected.")
                if response.status_code == 429:
                    raise ProviderRateLimited("Speech recognition rate limit reached.")
                if response.status_code in (400, 422):
                    raise ProviderBadAudio("Speech recognition rejected the audio format or duration.")
                if response.status_code >= 500:
                    last_exc = ProviderUnavailable(
                        f"Speech recognition service error (HTTP {response.status_code})."
                    )
                    if attempt == 0:
                        continue
                    raise last_exc
                if response.status_code >= 400:
                    raise ProviderUnavailable(
                        f"Speech recognition request failed (HTTP {response.status_code})."
                    )

                latency_ms = int((time.monotonic() - start_time) * 1000)
                payload = response.json()
                return TranscriptionResult(
                    transcript=str(payload.get("transcript") or ""),
                    language_code=payload.get("language_code") or language_code,
                    provider_name=self.provider_name,
                    model=self.model,
                    request_id=payload.get("request_id"),
                    latency_ms=latency_ms,
                )

        if last_exc is not None:
            raise last_exc
        raise ProviderUnavailable("Speech recognition failed.")
