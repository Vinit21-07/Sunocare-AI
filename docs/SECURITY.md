# SunoCare AI — Security Architecture

This document explains how authentication, session handling, and baseline security controls work in SunoCare AI.

---

## 1. Authentication & Session Design

- **Password Hashing (Argon2id):** Passwords are hashed using `argon2-cffi` (`Type.ID`, Argon2id). Plaintext passwords and session tokens are never stored in the database or logged.
- **Timing-Safe Login Errors:** When a login email is unknown or an account is inactive, the backend still performs an Argon2id verification against a dummy hash and returns the exact same `401` message (`"Incorrect email or password"`) as a wrong password.
- **JWT in `HttpOnly` Cookie & Session Lifetime:** On doctor login or registration, the backend issues a signed `HS256` JWT (`sub`, `role`, `tv` `token_version`, `rem`, `iat`, `exp`) and sets it **only** in an `HttpOnly` cookie (`sunocare_session` by default via `COOKIE_NAME`).
  - When `remember=True` (default, *"Keep me signed in on this device"*), the cookie has a **30-day `Max-Age`** and uses **sliding renewal** (re-issued automatically when the token is older than 24 hours and the doctor is active).
  - When `remember=False` (recommended on shared computers), the cookie is a **browser-session cookie** with no `Max-Age` attribute.
- **`token_version` & Sign Out Everywhere:** `users.token_version` (integer, default `1`) is embedded in every JWT and checked on `get_current_user`. Calling `POST /api/auth/logout-all` increments `token_version` in PostgreSQL and clears the cookie, immediately invalidating all prior tokens across all browsers/devices (`401`).
- **Cookie Flags:** `HttpOnly=True`, `SameSite=Lax`, `Path=/`, and `Secure` controlled by `COOKIE_SECURE` (`false` in local HTTP dev, `true` in HTTPS production).
- **CORS:** Configured with `allow_credentials=True` and explicit origins from `CORS_ORIGINS` (wildcard `*` is never allowed).
- **Role-Based Access Control:** Backend routes use `get_current_user` and `require_role("patient" | "doctor")` dependencies, returning `401` for unauthenticated/inactive sessions and `403` for mismatched roles. `GET /api/languages` is intentionally public because it returns only static language metadata and no personal data.
- **Doctor Data-Minimisation Rules:** `GET /api/doctor/dashboard`, `GET /api/doctor/queue`, and `GET /api/doctor/consultations/{id}` return only consultations in the open queue (`submitted`, `doctor_id IS NULL`) or claimed by `current_user.id`, never return `draft` consultations, and use dedicated response schemas that never include patient email, `password_hash`, or guest `access_code`.
- **Guest Patient Access & Purge:** Patients authenticate via ephemeral guest sessions (`POST /api/guest/start` with `20/hour/IP` rate limit and honeypot field; `POST /api/guest/resume` with `10/15m/IP` rate limit and generic `"Code not found or expired"` error) using an 8-character `secrets`-generated `access_code` stored in an `HttpOnly`, `SameSite=Lax` JWT cookie. Expired guest users and their cascaded profiles/consultations are purged at startup and hourly (`GUEST_RETENTION_HOURS`, default `72`). Access codes are never logged. Registration (`POST /api/auth/register`) is restricted to `doctor` accounts only.
- **Patient Profile Data Minimisation:** `date_of_birth` in `patient_profiles` is treated as sensitive personal data and is strictly **optional**. Profile endpoints (`GET/PUT /api/patient/profile`) always operate on `current_user.id` with no user ID in the URL, and health history fields (allergies, medications, conditions) are never pre-filled in profiles.
- **Audio Segments, Consent-Gated Recording & Safe `ffmpeg` Invocation:**
  - `POST /api/audio/transcribe` handles one segment at a time; `AUDIO_SEGMENT_MAX_SECONDS` defaults to 28 seconds and never exceeds Sarvam's approximately 30-second per-request limit. `AUDIO_MAX_SECONDS` remains a backward-compatible fallback.
  - Segment audio is normalized in temporary files and **always deleted in a `finally` block**. Segment bytes are never stored in the database; only per-consultation segment seconds and transcript/idempotency metadata are retained, and those records cascade-delete with the consultation.
  - The client uses one microphone stream, cuts independent segments at silence after 18 seconds or hard-cuts at 26 seconds, uploads with concurrency 2, and keeps failed parts visible for retry. `AUDIO_SESSION_MAX_MINUTES` defaults to 120 per consultation; `0` disables this cap. STT requests are limited to 40 per user per minute.
  - The complete patient recording is uploaded to `/api/intake/audio` only after explicit listen consent, is capped at 8 MB, checked for WebM/Opus magic bytes, and stored for the guest-retention period (default 72 hours). With consent off, the complete recording is never uploaded.
  - Doctor voice replies (`rx_voice`) are stored up to 8 MB for reply playback; neither the full patient recording nor the doctor reply audio is sent to an AI provider. Their separate STT segments are temporary as above.
  - `ffprobe` and `ffmpeg` are invoked via `subprocess.run` with explicit argument lists (`shell=False`), a 30-second timeout, and only internal temp file paths (never user-supplied filenames or strings). Audio content and user filenames are never logged.
- **Speech-to-Text (STT) Security & Rate Limiting:**
  - `SARVAM_API_KEY` is read exclusively in the backend, never exposed to the frontend, never returned in error payloads, and never logged.
  - `POST /api/audio/transcribe` never logs transcript text or audio—only metadata (`provider`, `model`, `request_id`, `language_code`, `duration_seconds`, `status`, `latency_ms`).
  - `POST /api/audio/transcribe` enforces an in-memory per-user rate limit of **40 requests per minute** (`HTTP 429`) to protect paid API credits.

---

## 2. Secret Key Rules

- `BACKEND_SECRET_KEY` signs all session JWTs.
- At application startup (`lifespan`), if `BACKEND_SECRET_KEY` is empty or still `"replace-with-generated-value"`:
  - In `ENVIRONMENT=development`: a warning is logged at startup.
  - In `ENVIRONMENT=production`: the backend **refuses to start** (`RuntimeError`).
- Never commit `.env` or real secrets to git.

---

## 3. Rate Limiting

- `POST /api/auth/login` enforces a limit of **5 failed attempts per `(email, IP)` in 15 minutes**, returning `HTTP 429` when exceeded and resetting on a successful login.
- **Per-process limitation:** The current rate limiter is stored in memory inside the FastAPI process (`LoginRateLimiter`). In a multi-worker or multi-container production deployment, this would move to a shared store such as **Redis**.

---

## 4. Known Limitations (Hackathon Prototype)

- **In-memory rate limiter:** Per-process only; not shared across multiple backend replicas (planned migration to Redis for production).
- **No email verification:** Registered email addresses are not verified via confirmation email yet.
- **No password reset:** Self-service forgot/reset password flows are not implemented yet.
- **No doctor identity verification:** Doctor accounts are self-selected during registration and are **not** verified against medical council registries (clearly labelled in the UI).
- **No refresh tokens:** Sessions rely on a single sliding/fixed-expiry `HttpOnly` JWT cookie (`480` minutes by default).
- **No audit log yet:** Authentication events and record access are not yet persisted to an immutable audit log table.


## 5. File Upload Security

Patient-uploaded reports and photos are handled with the following safeguards:

- **Storage in PostgreSQL:** Files are stored in the `consultation_files` table as binary data (`bytea`), not on the local filesystem. This ensures files persist across container restarts and can be deleted atomically with cascade.

- **Magic-byte validation:** The backend ignores the client-supplied `Content-Type` and filename, validating files strictly by magic bytes:
  - JPEG: `\xff\xd8\xff`
  - PNG: `\x89PNG\r\n\x1a\n`
  - WebP: `RIFF....WEBP`
  - PDF: `%PDF-`

- **EXIF/GPS stripping:** All images are re-encoded via Pillow after applying `ImageOps.exif_transpose()`, removing embedded metadata including GPS coordinates.

- **Size limits:** Max 3 MB per file, max 5 files per consultation. Images are resized to max 1600px on the longest side before storage.

- **Encrypted PDF rejection:** Files containing `/Encrypt` in the first or last 8KB are rejected.

- **Decompression bomb protection:** `Image.MAX_IMAGE_PIXELS = 25_000_000` prevents malicious images from consuming excessive memory.

- **Doctor-only access:** Files can only be downloaded by the doctor who has claimed the consultation. The download endpoint sets:
  - `Content-Disposition: inline; filename="..."`
  - `X-Content-Type-Options: nosniff`
  - `Cache-Control: no-store`

- **No AI processing:** Files are NEVER sent to STT, translation, or LLM services.

- **72-hour retention:** Files are cascade-deleted when the guest user expires (`GUEST_RETENTION_HOURS`, default 72).

- **Filename sanitization:** Server-generated safe filenames (`{kind}_{uuid12}.{ext}`), never using the user-supplied filename.

- **Rate limiting:** Max 20 file uploads per hour per user (in-memory rate limiter).

Doctor reply media uses separate `rx_voice` and `rx_image` kinds. Only the doctor who claimed the consultation can upload them, and only the patient who owns a replied consultation can retrieve them through `/api/intake/reply-files/{id}`. Reply uploads allow at most 6 files total (maximum 5 images), 5 MB per image/PDF, and 8 MB per voice message; image files are re-encoded with Pillow to strip metadata. Magic bytes are validated independently of the submitted filename and content type. Every media download uses `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`; no filename or media bytes are logged, and all records cascade-delete with guest purge.
