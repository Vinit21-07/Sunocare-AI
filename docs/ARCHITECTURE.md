# SunoCare AI — Planned Architecture

> **Status:** Everything described in this document is **planned** and not yet implemented.

## 1. Tech Stack (Planned)

- **Frontend (planned):** React + TypeScript + Vite + Tailwind CSS
- **Backend (planned):** FastAPI (Python 3.12) with Pydantic schemas and typed service/provider layers
- **Database (planned):** PostgreSQL with SQLAlchemy ORM and Alembic migrations
  - `users` table (implemented in Step 5): `id` (UUID), `email` (unique, lowercase), `password_hash` (Argon2id), `full_name`, `role` (`patient` | `doctor`), `is_active`, `terms_accepted_at`, `created_at`, `updated_at`
  - `consultations` table (implemented in Step 6, extended in Step 7): `id` (UUID), `patient_id` (FK → `users.id`, indexed), `doctor_id` (nullable FK → `users.id`), `status` (`draft` | `submitted` | `reviewed`), `submitted_at` (nullable timestamptz), `created_at`, `updated_at`
  - `patient_profiles` table (implemented in Step 8): `user_id` (UUID PK & FK → `users.id` ON DELETE CASCADE), `preferred_language` (nullable BCP-47 string), `date_of_birth` (nullable date), `created_at`, `updated_at`
- **Implemented API endpoints:**
  - `GET /api/health` — system & database health check
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  - `GET /api/languages` (public — no personal data) — returns all 23 languages from `backend/app/core/languages.py`
  - `GET /api/patient/profile`, `PUT /api/patient/profile` (patient role required) — read/update current patient's name, preferred language, and optional date of birth
  - `GET /api/patient/dashboard` (patient role required) — returns `{user: {full_name}, profile_complete, preferred_language, counts: {total, draft, submitted, reviewed}, recent_consultations: [...]}` scoped strictly to the signed-in patient
  - `GET /api/doctor/dashboard` (doctor role required) — returns `{user: {full_name}, counts: {awaiting_review, reviewed, patients}, queue: [...], recent_reviewed: [...], activity: [...]}` scoped strictly to `doctor_id == current_user.id`, excluding `draft` consultations, and never exposing patient email or account fields
  - `POST /api/audio/check` (patient role required) — streams multipart audio upload into a temporary file, probes with `ffprobe`, normalises to 16 kHz mono 16-bit PCM WAV with `ffmpeg` + `volumedetect`, returns metadata (`duration_seconds`, `too_quiet`, `mean_volume_db`, etc.), and **always deletes temporary files without persisting audio**
  - `GET /api/audio/limits` (patient role required) — returns `{max_seconds, max_bytes}`
  - `GET /api/ai/status` (authenticated) — returns `{stt: {available, provider, model}}`
  - `POST /api/audio/transcribe` (patient role required) — validates/normalises audio in temporary storage, calls `SpeechToTextProvider.transcribe()` using the patient's `preferred_language`, returns `{transcript, empty, language_code, provider, model, request_id, duration_seconds, ai_generated: true}`, and always deletes temp files
- **Public Website Routes (lazy-loaded via `React.lazy`):** `/`, `/how-it-works`, `/for-patients`, `/for-doctors`, `/languages`, `/safety`, `/roadmap`, `/faq`, `/about`, `/credits`, plus `/status` and `*` (404).
- **Containerization (planned):** Docker Compose orchestrating frontend, backend, and PostgreSQL services

## 2. AI Provider Interfaces (Planned)

All AI capabilities sit behind backend provider interfaces in `backend/app/providers/` so implementations can be swapped independently:

- **`stt`** (Speech-to-Text) — implemented in Step 10 (`backend/app/providers/stt/base.py`, `SarvamSTTProvider`, `get_stt_provider` factory)
- **`translate`** (Translation) — planned
- **`tts`** (Text-to-Speech) — planned
- **`llm`** (Structured symptom extraction) — planned

The **Sarvam AI** adapter is planned as the first concrete provider implementation, alongside a `"none"` fallback mode that surfaces an explicit **"AI not configured"** state without faking responses.

## 3. Consultation Data Flow (Planned)

```text
Patient records audio (browser)
  -> Backend stores/processes audio and transcribes via `stt` provider
  -> Backend translates transcript via `translate` provider (labelled AI-generated)
  -> Backend extracts structured facts via `llm` provider, attaching a supporting transcript quote to each fact (unmentioned fields stored as "not stated")
  -> Patient reviews original statement, AI translation, and structured facts, then confirms
  -> Doctor reviews, edits/corrects any details, and writes a reply
  -> Backend translates doctor reply and synthesizes speech via `tts` provider for the patient
```

Every stage preserves the original patient statement and marks AI-generated outputs clearly so both patients and doctors can verify accuracy.
