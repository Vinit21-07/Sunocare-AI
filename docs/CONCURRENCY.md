# SunoCare AI — Concurrency Architecture

This document explains how coroutines, threads, processes, locks, and race conditions are handled in this repository.

---

## 1. Coroutines (Async Event Loop)

FastAPI runs HTTP and WebSocket handlers on a single `asyncio` event loop per worker process:
- **Network I/O** (`httpx.AsyncClient` calls to Sarvam/Bhashini, WebSocket frames in `backend/app/api/ws.py`) uses `await` so the event loop stays responsive to other requests.
- **No blocking calls on the event loop:** Blocking CPU or subprocess operations are offloaded to a worker thread pool with `asyncio.to_thread(...)`:
  - `backend/app/services/audio_service.py`: `_probe_audio` (`ffprobe`) and `_normalize_and_measure_volume` (`ffmpeg`).
  - `backend/app/services/file_service.py`: `_validate_pdf` and `_sanitize_image` (Pillow EXIF stripping and resizing).
  - `backend/app/providers/bhashini.py`: `wav_path.read_bytes()` before base64 encoding.
- **Graceful shutdown:** `lifespan` in `backend/app/main.py` cancels `_hourly_guest_purge_loop` and awaits `purge_task` to handle `CancelledError` cleanly on SIGTERM.

---

## 2. Threads & Thread Safety

- In-memory rate limiters (`backend/app/core/rate_limit.py`) and `CircuitBreaker` (`backend/app/providers/resilience.py`) protect shared dicts with `threading.Lock` so FastAPI sync endpoints running in AnyIO worker threads cannot corrupt state.
- `asyncio.to_thread(...)` runs blocking `ffmpeg`, `ffprobe`, Pillow, and file-read calls on the default thread pool without stalling the event loop.

---

## 3. Processes & Container Runtime

- `backend/Dockerfile` runs Uvicorn as the non-root user `appuser` (`addgroup --system appgroup && adduser --system --ingroup appgroup appuser`).
- Each worker process has its own in-memory rate limiter, circuit breaker, and `ProviderConcurrencyLimiter` semaphore; horizontal scaling moves rate limiting and job coordination to PostgreSQL (and Redis in larger deployments).
- `docker-compose.yml` configures health checks on `db` (`pg_isready`) and `backend` (`/api/health`).
- Upload memory limits are enforced while streaming in 64 KiB chunks (`AUDIO_MAX_BYTES` in `audio_service.py` and `MAX_FILE_BYTES = 3 MB` in `file_service.py`), aborting immediately with HTTP `413` instead of buffering unbounded payloads.

---

## 4. Bounded Concurrency & Backpressure

- `ProviderConcurrencyLimiter` (`backend/app/providers/resilience.py`) wraps provider calls in per-task `asyncio.Semaphore` limits (`stt: 8`, `translate: 12`, `tts: 8`).
- When all slots are busy beyond `acquire_timeout` (0.5 s), it raises `ProviderBackpressureError`, which `translate.py` and `tts.py` map to HTTP `503` (`code: "ai_backpressure"`) instead of letting queues grow without bound.

---

## 5. Locks & Race Conditions

- **Two doctors claiming the same case (`backend/app/services/doctor_dashboard_service.py`):**
  - `claim_consultation` executes one atomic conditional update:
    ```sql
    UPDATE consultations SET doctor_id = :doc, claimed_at = :now
    WHERE id = :cid AND status = 'submitted' AND doctor_id IS NULL
    RETURNING id
    ```
  - PostgreSQL serializes row updates so exactly one doctor wins and the other gets HTTP `409 Conflict`.
- **Job queue worker (`backend/app/services/job_worker.py`):**
  - `claim_next_job` uses `SELECT ... FOR UPDATE SKIP LOCKED` on `background_jobs` so multiple concurrent workers never claim the same job.
  - Failed jobs retry with exponential backoff (`5 * 2^attempts` seconds) and transition to `failed` when `attempts >= max_attempts`.
- **Idempotency (`backend/app/services/idempotency_service.py`):**
  - `uq_idempotency_scope_actor_key` prevents duplicate submission/reply records when clients retry with the same `Idempotency-Key`; payload mismatches return `409 Conflict`.
