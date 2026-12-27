# SunoCare AI

SunoCare AI is a prototype for multilingual patient-to-doctor communication. It is intended to help patients share their own words and receive a doctor's response; it is not a diagnostic or treatment system.

## Current status

| Area | Status | Evidence / limitation |
| --- | --- | --- |
| Frontend production build | Pass | `npm.cmd run build` completed. Existing CSS pseudo-selector and large-chunk warnings remain. |
| Focused dropdown/profile/dictionary tests | Pass | 10 tests passed across the selector, patient profile, and language dictionary suites. |
| Frontend full test suite | Fail | Latest full run: 78 passed, 3 failed across 2 files. Hindi/Marathi wizard tests pass in isolation (3/3); remaining failures are in doctor dashboard records/retry and role/password tests. |
| Backend Python syntax | Pass | `python -m compileall -q backend/app backend/tests` completed. This is not a backend test run. The Prompt 1 read-back role regression test was added but could not be run because pytest is unavailable. |
| Backend pytest / fresh-database migration | Not verified | `pytest` and `alembic` are unavailable in the active Python environment; Docker could not connect to its engine. |
| Browser/mobile/desktop audit | Not verified | No browser-driven visual run was available. Responsive layout is not claimed as visually verified. |
| Live Sarvam APIs / all-language operation | Not verified | Requires provider credentials and live provider access; no live language pass claims are made. |
| Full patient → doctor → patient loop | Not verified end to end | No running backend/database/provider was available for full-flow verification. |

Features present in code include guest patient intake, language selection, typed and speech-related intake paths, doctor queue/detail/reply flows, reply translation fallback, patient tracking, and patient records. Code presence is not proof of successful live operation. Provider-backed features require server-side credentials/configuration.

## Problem and intended use

Patients and clinicians may not share a language or communication mode. This prototype explores collecting patient-reported words and delivering a doctor's communication while retaining the original content for context. It must not replace clinical judgement or emergency services.

## Architecture

- `frontend/`: React, TypeScript, Vite, React Router, and TanStack Query.
- `backend/`: FastAPI REST API, SQLAlchemy models, and Alembic migrations.
- PostgreSQL: consultations, accounts, and configured persisted data.
- Provider adapters: server-side speech recognition, translation, read-aloud, and configured text extraction. Secrets remain server-side.
- Docker Compose: local multi-service development setup.

## APIs and external services

- SunoCare backend REST endpoints under `/api`.
- Sarvam AI APIs for speech-to-text, translation, text-to-speech, and any configured supported text model. Availability, coverage, quotas, and behavior depend on provider documentation, account access, and server configuration; they have not been live-tested here.
- Browser speech synthesis may be available as a device-dependent fallback. Voice availability varies by browser and operating system and is not guaranteed.

Never put provider keys or database credentials into frontend code, Vite variables, README, or source control.

## Languages: UI listing, not provider pass/fail

The patient language selector lists 23 options. Selection in the UI does not establish that a provider supports every operation for that language. No live end-to-end language test was completed in this environment.

| Language | UI option | Live STT / translation / TTS |
| --- | --- | --- |
| Assamese | Yes (beta) | Not tested |
| Bengali | Yes (beta) | Not tested |
| Bodo | Yes (beta) | Not tested |
| Dogri | Yes (beta) | Not tested |
| English | Yes | Not tested |
| Gujarati | Yes (beta) | Not tested |
| Hindi | Yes | Not tested |
| Kannada | Yes (beta) | Not tested |
| Kashmiri | Yes (beta) | Not tested |
| Konkani | Yes (beta) | Not tested |
| Maithili | Yes (beta) | Not tested |
| Malayalam | Yes (beta) | Not tested |
| Manipuri (Meitei) | Yes (beta) | Not tested |
| Marathi | Yes | Not tested |
| Nepali | Yes (beta) | Not tested |
| Odia | Yes (beta) | Not tested |
| Punjabi | Yes (beta) | Not tested |
| Sanskrit | Yes (beta) | Not tested |
| Santali | Yes (beta) | Not tested |
| Sindhi | Yes (beta) | Not tested |
| Tamil | Yes (beta) | Not tested |
| Telugu | Yes (beta) | Not tested |
| Urdu | Yes (beta) | Not tested |

## Safety limits and planned work

- Flow: patient describes the problem -> doctor analyses it -> doctor advises or prescribes -> patient receives it in their language. AI does not diagnose or prescribe. Medical advice comes only from the doctor. Call **112** for emergencies.
- Prescription images must remain original; do not OCR, interpret, or translate them. The doctor should separately type or dictate instructions.
- Transcripts and AI-generated translations can be wrong. Keep original words visible and treat translations as assistance, not clinical truth.
- Any extracted facts should be explicitly stated by the patient and grounded in exact source quotes. Extraction failure should leave the plain transcript usable.
- Before real deployment, validate privacy/security controls, file authorization and deletion, provider behavior, migration upgrades, keyboard/screen-reader behavior, responsive layouts, every enabled language, and sensitive wording with qualified reviewers.

Planned/unverified work: repair the remaining failing frontend flows/fixtures; run backend tests and Alembic against a fresh database; perform browser-based mobile/desktop checks; and live-test each provider and language modality.

## Local setup

### Prerequisites

- Node.js LTS and npm
- Python version required by backend project configuration
- Docker Desktop with PostgreSQL support (recommended)

### Run with Docker Compose

1. Create a local `.env` from the project environment template if present. Do not commit it; add only locally required values.
2. Start Docker Desktop.
3. From the repository root run:

   ```powershell
   docker compose up --build
   ```

4. Open the frontend at `http://localhost:5173`, backend health at `http://localhost:8000/api/health`, and API documentation at `http://localhost:8000/docs`.
5. Run frontend checks from `frontend/`:

   ```powershell
   npm ci
   npm test
   npm run build
   ```

6. With the backend service running, run backend tests and migrations in its environment, for example:

   ```powershell
   docker compose exec backend pytest
   docker compose exec backend alembic upgrade head
   ```

These are setup instructions, not claims that all commands passed during this audit. Before deployment, inspect the current Compose/environment configuration and verify migrations against an empty disposable database.

## Deployment outline

1. Provision PostgreSQL and a private application service with TLS.
2. Configure database URL, strong application secrets, cookie/security settings, allowed origins, retention settings, and optional Sarvam credentials through a secret manager.
3. Build and deploy using the repository's Docker configuration.
4. Apply Alembic migrations as a controlled deployment step and verify health checks.
5. Test authentication, patient/doctor access boundaries, retention/deletion, file authorization, backups, and provider fallbacks before accepting real users.

Deployment has not been verified from this environment. Do not deploy with demo credentials or test patient data.

## Further documentation

- [Project Rules](docs/PROJECT_RULES.md)
- [Development Progress](docs/PROGRESS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Master prompts](docs/MASTER_PROMPTS.md)
- [Prompt 1 audit findings and requirements](docs/audit/PROMPT_1_FINDINGS.md)
- [AI Providers & Language Status](docs/AI_PROVIDERS.md)
- [Healthcare Safety Safeguards](docs/SAFETY.md)
