# SunoCare AI — AI Providers & Language Status

## 1. Planned AI Providers

> **Note:** Capabilities, supported languages, rate limits, and pricing for every provider must be verified against each provider's official documentation before implementation.

- **Sarvam AI (Primary for MVP):**
  - **Speech-to-Text (implemented in Step 10):** `POST https://api.sarvam.ai/speech-to-text` (`SarvamSTTProvider` in `backend/app/providers/stt/sarvam.py`), using `model="saaras:v4"` and `mode="transcribe"` (preserving the patient's original spoken words in their original language), with `language_code` passed from the patient's profile.
  - **Duration limit:** Sarvam's REST STT endpoint accepts about **30 seconds** per request. The client cuts one microphone stream into independent decodable segments at the first qualifying silence after 18 seconds and hard-cuts at 26 seconds. The backend enforces `AUDIO_SEGMENT_MAX_SECONDS=28` (never raise it above the provider limit); `AUDIO_MAX_SECONDS` remains a backward-compatible fallback.
  - **Unlimited session model:** Recording sessions have no client-side elapsed-time maximum. The backend counts segment seconds per consultation and enforces `AUDIO_SESSION_MAX_MINUTES=120` by default; `0` disables that session cap. STT rate limit is 40 requests per user per minute.
  - **Audio handling:** Segment bytes are temporary and never stored server-side. The full patient recording is uploaded only after explicit listen consent (8 MB max, 72-hour retention); doctor reply audio is stored to deliver the original voice (8 MB max, 72-hour retention). Neither full recording is sent to an AI provider.
  - **Supported formats:** Browser uploads (WebM/Opus, MP4/M4A, OGG/Opus, WAV) are validated with `ffprobe` and normalised to 16 kHz mono 16-bit PCM WAV before sending to Sarvam.
  - **Language status:** Marathi (`mr-IN`), Hindi (`hi-IN`), and English (`en-IN`) remain `in_development` with `tested = no` until human speech recognition tests are logged in [docs/STT_TEST_LOG.md](STT_TEST_LOG.md).
  - **Translation (implemented in Step 11):** `POST https://api.sarvam.ai/translate` (`SarvamTranslationProvider` in `backend/app/providers/translate/sarvam.py`), defaulting to `model="sarvam-translate:v1"` (2000-char limit; `mayura:v1` also supported with a 1000-char limit). Long inputs are split into sentence-based chunks under 90% of the model limit. Deterministic number checks flag `numbers_may_have_changed`. Translation remains `in_development` / `tested = no` until human tests are logged in [docs/TRANSLATION_TEST_LOG.md](TRANSLATION_TEST_LOG.md).
  - **Text-to-Speech (implemented in Step 12):** `POST https://api.sarvam.ai/text-to-speech` (`SarvamTTSProvider` in `backend/app/providers/tts/sarvam.py`).
    - **API probe findings (live, 2026-12-23):** The correct request field name is **`target_language_code`** (not `language_code`). `bulbul:v2` is deprecated — the endpoint returns a 400 error directing callers to use **`bulbul:v3`**. Speaker `shubh` is valid for `bulbul:v3`. Response shape: `{"request_id": "...", "audios": ["<base64 WAV string>"]}`. The first element of `audios` is decoded as a WAV file.
    - **Text requirement:** The text must contain at least one character from the target language's script. English text must use `en-IN`; Devanagari text must use `mr-IN` or `hi-IN`.
    - **Sample rate:** 24000 Hz WAV.
    - **TTS languages enabled:** `mr-IN`, `hi-IN`, `en-IN` (`cap_tts=True` in `languages.py`).
    - **Pace:** Clamped to 0.75–1.25 on the backend before sending to the provider.
    - **Nothing stored:** Audio bytes are streamed directly to the client; no file is written to disk or database.
    - TTS remains `in_development` / `tested = no` until human listening tests are logged in [docs/TTS_TEST_LOG.md](TTS_TEST_LOG.md).
- **BHASHINI (Secondary):** Government of India language platform; requires registration and onboarding before integration.
- **AI4Bharat IndicTrans2 & IndicConformer (Future, self-hosted):** Open models for translation and speech recognition planned for future self-hosted evaluation.

---

## 2. Language Status Table

Per [docs/PROJECT_RULES.md](PROJECT_RULES.md), SunoCare AI never claims support for any language, dialect, or sign language until it has been implemented and tested.

**Single source of truth:** [backend/app/core/languages.py](../backend/app/core/languages.py) defines all 23 language entries (English + all 22 scheduled Indian languages), their BCP-47 codes, native names, scripts, and rollout status (`in_development` for Marathi `mr-IN`, Hindi `hi-IN`, and English `en-IN`; `planned` for all others).

| language | speech-to-text | translation | text-to-speech | tested (yes/no) |
| --- | --- | --- | --- | --- |
| Marathi | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Hindi | not yet evaluated | not yet evaluated | not yet evaluated | no |
| English | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Assamese | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Bengali | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Bodo | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Dogri | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Gujarati | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Kannada | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Kashmiri | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Konkani | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Maithili | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Malayalam | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Manipuri (Meitei) | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Nepali | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Odia | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Punjabi | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Sanskrit | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Santali | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Sindhi | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Tamil | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Telugu | not yet evaluated | not yet evaluated | not yet evaluated | no |
| Urdu | not yet evaluated | not yet evaluated | not yet evaluated | no |
