# SunoCare AI — Security Architecture

This document explains how authentication, session handling, and baseline security controls work in SunoCare AI.

---

## 1. Authentication & Session Design

- **Password Hashing (Argon2id):** Passwords are hashed using `argon2-cffi` (`Type.ID`, Argon2id). Plaintext passwords and session tokens are never stored in the database or logged.
- **Timing-Safe Login Errors:** When a login email is unknown or an account is inactive, the backend still performs an Argon2id verification against a dummy hash and returns the exact same `401` message (`"Incorrect email or password"`) as a wrong password.
- **JWT in `HttpOnly` Cookie:** On login or registration, the backend issues a signed `HS256` JWT (`sub` user ID, `role`, `iat`, `exp` defaulting to `480` minutes via `JWT_ACCESS_TOKEN_EXPIRE_MINUTES`) and sets it **only** in an `HttpOnly` cookie (`sunocare_session` by default via `COOKIE_NAME`). The token is never returned in JSON response bodies.
- **Cookie Flags:** `HttpOnly=True`, `SameSite=Lax`, `Path=/`, and `Secure` controlled by `COOKIE_SECURE` (`false` in local HTTP dev, `true` in HTTPS production).
- **CORS:** Configured with `allow_credentials=True` and explicit origins from `CORS_ORIGINS` (wildcard `*` is never allowed).
- **Role-Based Access Control:** Backend routes use `get_current_user` and `require_role("patient" | "doctor")` dependencies, returning `401` for unauthenticated/inactive sessions and `403` for mismatched roles.
- **Doctor Data-Minimisation Rules:** `GET /api/doctor/dashboard` returns only consultations where `doctor_id == current_user.id`, never returns `draft` consultations, and uses a dedicated response schema (`DoctorQueueItem`) that includes only `id`, `patient_name` (`users.full_name`), `status`, and `submitted_at`—never patient email, `password_hash`, or other account fields.
- **Patient Profile Data Minimisation:** `date_of_birth` in `patient_profiles` is treated as sensitive personal data and is strictly **optional**. Profile endpoints (`GET/PUT /api/patient/profile`) always operate on `current_user.id` with no user ID in the URL, and health history fields (allergies, medications, conditions) are never pre-filled in profiles.
- **Audio Upload Limits, No Persistence & Safe `ffmpeg` Invocation:**
  - `POST /api/audio/check` streams uploads in 64 KiB chunks and aborts immediately with `413` if `AUDIO_MAX_BYTES` (default `10485760` bytes) is exceeded, and rejects recordings longer than `AUDIO_MAX_SECONDS` (default `120` seconds).
  - Audio is written only to temporary files and **always deleted in a `finally` block**—nothing is persisted to disk or database.
  - `ffprobe` and `ffmpeg` are invoked via `subprocess.run` with explicit argument lists (`shell=False`), a 30-second timeout, and only internal temp file paths (never user-supplied filenames or strings). Audio content and user filenames are never logged.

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
