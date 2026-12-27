# SunoCare AI — Language Support & Capability Report

> **Verification rule:** Every language and task is marked **Beta** until reviewed by a native speaker and logged in `STT_TEST_LOG.md`, `TRANSLATION_TEST_LOG.md`, or `TTS_TEST_LOG.md`. Only native-speaker-reviewed entries may be marked **Verified**.

## Provider Architecture
- **Unified interface:** `backend/app/providers/unified.py` (`LanguageProvider`)
- **Primary adapter:** `SarvamUnifiedProvider` (`saaras:v4` STT, `sarvam-translate:v1` Translation, `bulbul:v3` TTS)
- **Secondary adapter:** `BhashiniLanguageProvider` (discovers `serviceId` and `callbackUrl` dynamically via `POST https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline` and calls `https://dhruva-api.bhashini.gov.in/services/inference/pipeline` using raw `Authorization` header from `BHASHINI_USER_ID` / `BHASHINI_ULCA_API_KEY`)
- **Resilience:** Per-task timeout, max 1 retry per provider, `CircuitBreaker` (`backend/app/providers/resilience.py`), and explicit `fallback_options: ["typing", "human_interpreter"]` when all providers fail (never silently switching language).
- **Translation cache & safety:** `translation_cache` table keyed by SHA-256 of `(text, source_language, target_language, model)` with TTL bounded by `GUEST_RETENTION_HOURS` (72h); deterministic warnings for `numbers_may_have_changed` and `negations_may_have_changed`.

## 23-Language Capability Matrix (Sarvam Primary)

| Code | Language | Script | Direction | STT | Translation | TTS (Provider) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `as-IN` | Assamese | Bengali | LTR | Yes | Yes | Text / Device fallback | Beta |
| `bn-IN` | Bengali | Bengali | LTR | Yes | Yes | Yes | Beta |
| `brx-IN` | Bodo | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `doi-IN` | Dogri | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `en-IN` | English | Latin | LTR | Yes | Yes | Yes | Beta |
| `gu-IN` | Gujarati | Gujarati | LTR | Yes | Yes | Yes | Beta |
| `hi-IN` | Hindi | Devanagari | LTR | Yes | Yes | Yes | Beta |
| `kn-IN` | Kannada | Kannada | LTR | Yes | Yes | Yes | Beta |
| `ks-IN` | Kashmiri | Arabic | **RTL** | Yes | Yes | Text / Device fallback | Beta |
| `kok-IN` | Konkani | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `mai-IN` | Maithili | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `ml-IN` | Malayalam | Malayalam | LTR | Yes | Yes | Yes | Beta |
| `mni-IN` | Manipuri (Meitei) | Meetei Mayek | LTR | Yes | Yes | Text / Device fallback | Beta |
| `mr-IN` | Marathi | Devanagari | LTR | Yes | Yes | Yes | Beta |
| `ne-IN` | Nepali | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `od-IN` | Odia | Odia | LTR | Yes | Yes | Yes | Beta |
| `pa-IN` | Punjabi | Gurmukhi | LTR | Yes | Yes | Yes | Beta |
| `sa-IN` | Sanskrit | Devanagari | LTR | Yes | Yes | Text / Device fallback | Beta |
| `sat-IN` | Santali | Ol Chiki | LTR | Yes | Yes | Text / Device fallback | Beta |
| `sd-IN` | Sindhi | Arabic | **RTL** | Yes | Yes | Text / Device fallback | Beta |
| `ta-IN` | Tamil | Tamil | LTR | Yes | Yes | Yes | Beta |
| `te-IN` | Telugu | Telugu | LTR | Yes | Yes | Yes | Beta |
| `ur-IN` | Urdu | Arabic | **RTL** | Yes | Yes | Text / Device fallback | Beta |
