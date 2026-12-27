import asyncio
import base64
import time
from pathlib import Path

import httpx

from app.core.languages import has_stt, has_translation, has_tts
from app.providers.stt.base import (
    ProviderAuthError,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    TranscriptionResult,
)
from app.providers.stt.sarvam import SarvamSTTProvider
from app.providers.translate.base import (
    TranslationAuthError,
    TranslationNotConfigured,
    TranslationProviderError,
    TranslationRateLimited,
    TranslationResult,
    TranslationTimeout,
    TranslationUnavailable,
)
from app.providers.translate.sarvam import SarvamTranslationProvider, detect_translation_warnings
from app.providers.tts.base import (
    TTSAuthError,
    TTSLanguageUnsupported,
    TTSNotConfigured,
    TTSRateLimited,
    TTSResult,
    TTSTimeout,
    TTSUnavailable,
)
from app.providers.tts.sarvam import SarvamTTSProvider
from app.providers.unified import LanguageProvider, LanguageTask

DEFAULT_ULCA_CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline"
DEFAULT_DHRUVA_INFERENCE_URL = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline"


def _bhashini_lang(code: str) -> str:
    """Convert BCP-47 code like 'hi-IN' to Bhashini ISO code like 'hi'."""
    return code.split("-", 1)[0].lower()


class SarvamUnifiedProvider(LanguageProvider):
    """Unified LanguageProvider backed by Sarvam AI STT, Translate, and TTS adapters."""

    provider_name = "sarvam"

    def __init__(
        self,
        api_key: str,
        *,
        stt_model: str = "saaras:v4",
        translate_model: str = "sarvam-translate:v1",
        tts_model: str = "bulbul:v3",
        tts_speaker: str = "shubh",
        base_url: str = "https://api.sarvam.ai",
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key.strip()
        self._stt = SarvamSTTProvider(
            self._api_key, model=stt_model, base_url=base_url, transport=transport
        ) if self._api_key else None
        self._translate = SarvamTranslationProvider(
            self._api_key, model=translate_model, base_url=base_url, transport=transport
        ) if self._api_key else None
        self._tts = SarvamTTSProvider(
            self._api_key, model=tts_model, speaker=tts_speaker, base_url=base_url, transport=transport
        ) if self._api_key else None

    def supports(self, language_code: str, task: LanguageTask) -> bool:
        if not self._api_key:
            return False
        if task == "stt":
            return has_stt(language_code)
        if task == "translate":
            return has_translation(language_code)
        return has_tts(language_code)

    async def transcribe(self, wav_path: Path, language_code: str) -> TranscriptionResult:
        if not self._stt:
            raise ProviderNotConfigured("Sarvam STT is not configured.")
        return await self._stt.transcribe(wav_path, language_code)

    async def translate(self, text: str, source_lang: str, target_lang: str) -> TranslationResult:
        if not self._translate:
            raise TranslationNotConfigured("Sarvam translation is not configured.")
        return await self._translate.translate(text, source_lang, target_lang)

    async def synthesize(self, text: str, language_code: str, pace: float = 1.0) -> TTSResult:
        if not self._tts:
            raise TTSNotConfigured("Sarvam TTS is not configured.")
        return await self._tts.synthesize(text, language_code, pace)


class BhashiniLanguageProvider(LanguageProvider):
    """Bhashini ULCA pipeline discovery + Dhruva inference adapter (uses env credentials only)."""

    provider_name = "bhashini"

    def __init__(
        self,
        user_id: str,
        ulca_api_key: str,
        *,
        pipeline_id: str = "",
        config_url: str = DEFAULT_ULCA_CONFIG_URL,
        inference_url: str = DEFAULT_DHRUVA_INFERENCE_URL,
        timeout_seconds: float = 25.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._user_id = user_id.strip()
        self._ulca_api_key = ulca_api_key.strip()
        self._pipeline_id = pipeline_id.strip()
        self._config_url = config_url
        self._inference_url = inference_url
        self._timeout_seconds = timeout_seconds
        self._transport = transport
        self._inference_auth_header = "Authorization"
        self._inference_auth_value = ""
        # Map (task_type, lang_short_or_pair) -> serviceId discovered from pipeline config
        self._discovered_services: dict[tuple[str, str], str] = {}

    @property
    def configured(self) -> bool:
        return bool(self._user_id and self._ulca_api_key)

    async def discover_capabilities(self) -> dict[tuple[str, str], str]:
        """Query ULCA getModelsPipeline to discover supported languages, serviceIds, and endpoint."""
        if not self.configured:
            return {}

        headers = {
            "userID": self._user_id,
            "ulcaApiKey": self._ulca_api_key,
            "Content-Type": "application/json",
        }
        body: dict = {
            "pipelineTasks": [
                {"taskType": "asr"},
                {"taskType": "translation"},
                {"taskType": "tts"},
            ],
            "pipelineRequestConfig": {},
        }
        if self._pipeline_id:
            body["pipelineRequestConfig"]["pipelineId"] = self._pipeline_id

        async with httpx.AsyncClient(
            timeout=self._timeout_seconds, transport=self._transport
        ) as client:
            resp = await client.post(self._config_url, headers=headers, json=body)
            resp.raise_for_status()
            data = resp.json()

        endpoint_info = data.get("pipelineInferenceAPIEndPoint") or {}
        if endpoint_info.get("callbackUrl"):
            self._inference_url = str(endpoint_info["callbackUrl"])
        key_info = endpoint_info.get("inferenceApiKey") or {}
        if key_info.get("name"):
            self._inference_auth_header = str(key_info["name"])
        if key_info.get("value"):
            self._inference_auth_value = str(key_info["value"])

        discovered: dict[tuple[str, str], str] = {}
        for task_block in data.get("pipelineResponseConfig") or []:
            task_type = str(task_block.get("taskType", "")).lower()
            for cfg in task_block.get("config") or []:
                service_id = str(cfg.get("serviceId", ""))
                lang_obj = cfg.get("language") or {}
                src = str(lang_obj.get("sourceLanguage", "")).lower()
                tgt = str(lang_obj.get("targetLanguage", "")).lower()
                if service_id and src:
                    key_lang = f"{src}->{tgt}" if task_type == "translation" and tgt else src
                    discovered[(task_type, key_lang)] = service_id

        self._discovered_services = discovered
        return discovered

    def supports(self, language_code: str, task: LanguageTask) -> bool:
        if not self.configured:
            return False
        short = _bhashini_lang(language_code)
        if task == "stt":
            return ("asr", short) in self._discovered_services
        if task == "tts":
            return ("tts", short) in self._discovered_services
        return any(
            k[0] == "translation" and (k[1].startswith(f"{short}->") or k[1].endswith(f"->{short}"))
            for k in self._discovered_services
        )

    async def _post_inference(self, payload: dict) -> dict:
        if not self.configured:
            raise RuntimeError("Bhashini credentials are not configured.")
        if not self._discovered_services:
            await self.discover_capabilities()
        auth_val = self._inference_auth_value or self._ulca_api_key
        headers = {
            self._inference_auth_header: auth_val,
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(
            timeout=self._timeout_seconds, transport=self._transport
        ) as client:
            resp = await client.post(self._inference_url, headers=headers, json=payload)
            if resp.status_code in (401, 403):
                raise PermissionError("Bhashini credentials rejected")
            if resp.status_code == 429:
                raise RuntimeError("Bhashini rate limited")
            resp.raise_for_status()
            return resp.json()

    async def transcribe(self, wav_path: Path, language_code: str) -> TranscriptionResult:
        if not self.configured:
            raise ProviderNotConfigured("Bhashini credentials are not configured.")
        start = time.monotonic()
        if not self._discovered_services:
            await self.discover_capabilities()
        short = _bhashini_lang(language_code)
        service_id = self._discovered_services.get(("asr", short))
        if not service_id:
            raise ProviderUnavailable(f"Bhashini ASR not discovered for {language_code}.")

        raw_bytes = await asyncio.to_thread(wav_path.read_bytes)
        audio_b64 = base64.b64encode(raw_bytes).decode("ascii")
        payload = {
            "pipelineTasks": [
                {
                    "taskType": "asr",
                    "config": {
                        "language": {"sourceLanguage": short},
                        "serviceId": service_id,
                        "audioFormat": "wav",
                        "samplingRate": 16000,
                    },
                }
            ],
            "inputData": {"audio": [{"audioContent": audio_b64}]},
        }
        try:
            data = await self._post_inference(payload)
        except PermissionError:
            raise ProviderAuthError("Bhashini authentication failed.") from None
        except httpx.TimeoutException:
            raise ProviderTimeout("Bhashini STT timed out.") from None
        except httpx.HTTPError:
            raise ProviderUnavailable("Bhashini STT unavailable.") from None

        output_list = (data.get("pipelineResponse") or [{}])[0].get("output") or [{}]
        transcript = str(output_list[0].get("source", "")).strip()
        return TranscriptionResult(
            transcript=transcript,
            language_code=language_code,
            provider_name="bhashini",
            model=service_id,
            request_id=None,
            latency_ms=int((time.monotonic() - start) * 1000),
        )

    async def translate(self, text: str, source_lang: str, target_lang: str) -> TranslationResult:
        if not self.configured:
            raise TranslationNotConfigured("Bhashini credentials are not configured.")
        if not self._discovered_services:
            await self.discover_capabilities()
        src = _bhashini_lang(source_lang)
        tgt = _bhashini_lang(target_lang)
        service_id = self._discovered_services.get(("translation", f"{src}->{tgt}"))
        if not service_id:
            raise TranslationUnavailable(f"Bhashini translation not discovered for {source_lang}->{target_lang}.")

        payload = {
            "pipelineTasks": [
                {
                    "taskType": "translation",
                    "config": {
                        "language": {"sourceLanguage": src, "targetLanguage": tgt},
                        "serviceId": service_id,
                    },
                }
            ],
            "inputData": {"input": [{"source": text}]},
        }
        try:
            data = await self._post_inference(payload)
        except PermissionError:
            raise TranslationAuthError("Bhashini authentication failed.") from None
        except httpx.TimeoutException:
            raise TranslationTimeout("Bhashini translation timed out.") from None
        except RuntimeError as exc:
            if "rate limited" in str(exc).lower():
                raise TranslationRateLimited("Bhashini rate limited.") from None
            raise TranslationUnavailable("Bhashini translation unavailable.") from None
        except httpx.HTTPError:
            raise TranslationUnavailable("Bhashini translation unavailable.") from None

        output_list = (data.get("pipelineResponse") or [{}])[0].get("output") or [{}]
        translated = str(output_list[0].get("target", "")).strip()
        if not translated:
            raise TranslationProviderError("Bhashini returned an empty translation.")
        return TranslationResult(
            translated_text=translated,
            provider="bhashini",
            model=service_id,
            source_lang=source_lang,
            target_lang=target_lang,
            chunks=1,
            warnings=detect_translation_warnings(text, translated, 1),
        )

    async def synthesize(self, text: str, language_code: str, pace: float = 1.0) -> TTSResult:
        if not self.configured:
            raise TTSNotConfigured("Bhashini credentials are not configured.")
        if not self._discovered_services:
            await self.discover_capabilities()
        short = _bhashini_lang(language_code)
        service_id = self._discovered_services.get(("tts", short))
        if not service_id:
            raise TTSLanguageUnsupported(f"Bhashini TTS not discovered for {language_code}.")

        payload = {
            "pipelineTasks": [
                {
                    "taskType": "tts",
                    "config": {
                        "language": {"sourceLanguage": short},
                        "serviceId": service_id,
                    },
                }
            ],
            "inputData": {"input": [{"source": text}]},
        }
        try:
            data = await self._post_inference(payload)
        except PermissionError:
            raise TTSAuthError("Bhashini authentication failed.") from None
        except httpx.TimeoutException:
            raise TTSTimeout("Bhashini TTS timed out.") from None
        except RuntimeError as exc:
            if "rate limited" in str(exc).lower():
                raise TTSRateLimited("Bhashini rate limited.") from None
            raise TTSUnavailable("Bhashini TTS unavailable.") from None
        except httpx.HTTPError:
            raise TTSUnavailable("Bhashini TTS unavailable.") from None

        audio_list = (data.get("pipelineResponse") or [{}])[0].get("audio") or [{}]
        b64 = str(audio_list[0].get("audioContent", ""))
        if not b64:
            raise TTSUnavailable("Bhashini returned empty audio.")
        return TTSResult(
            audio_bytes=base64.b64decode(b64),
            provider="bhashini",
            model=service_id,
            language=language_code,
            request_id=None,
        )
