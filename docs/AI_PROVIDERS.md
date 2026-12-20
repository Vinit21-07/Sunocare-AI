# SunoCare AI — AI Providers & Language Status

## 1. Planned AI Providers

> **Note:** Capabilities, supported languages, rate limits, and pricing for every provider must be verified against each provider's official documentation before implementation.

- **Sarvam AI (Primary for MVP):** Planned as the initial backend adapter for speech-to-text, translation, text-to-speech, and structured extraction.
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
