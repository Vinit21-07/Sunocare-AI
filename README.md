# SunoCare AI — An Inclusive Multilingual Healthcare Communication Platform for India

SunoCare AI is an inclusive multilingual healthcare communication and documentation assistant designed to bridge language barriers between patients and doctors in India. It helps patients record their symptoms in their preferred language, translates and structures key clinical details with full transparency and patient confirmation, and enables doctors to review, edit, and reply in a language the patient can understand and hear—while strictly acting as a documentation aid rather than a medical diagnostic tool.

## Project Status

| Area | Status | Notes |
| --- | --- | --- |
| Project scaffold & documentation | Done | Initial repository structure, rulebook, and docs created |
| Docker & dev environment | Done | FastAPI, React, PostgreSQL, and Docker Compose services |
| Frontend design system & landing page | Done | Tailwind v4 theme, UI components, `/design-system`, and landing page |
| Authentication & roles | Done | Argon2id registration/login, HttpOnly JWT cookies, and role guards |
| Voice recording & audio pipeline | In progress | Unlimited-length client chunking, temporary STT segments, optional consented patient recording |
| Speech-to-text, translation & TTS | In progress | Sarvam provider adapters, labelled output, ListenButton, and doctor translation preview |
| AI symptom intake & structured reports | Not started | — |
| Doctor review & consultation history | Not started | — |
| Automated tests & verification | In progress | Frontend build and 62 tests pass; 13 focused backend tests were previously recorded as passing; current full pytest and Alembic verification are blocked because Docker Desktop's Linux engine is unavailable and host pytest/ffmpeg are absent |

Step 12.5 is being implemented; see [docs/PROGRESS.md](docs/PROGRESS.md). STT uses independent client segments (18-second silence cut, 26-second hard cut, 28-second backend limit) rather than raising the provider request limit. The complete patient recording is stored only after explicit listen consent; doctor reply voice and prescription images are stored only as reply media. None of these stored media files is sent to an AI service.

See [docs/PROGRESS.md](docs/PROGRESS.md) for the full 20-step development checklist.

## Prerequisites (Windows)

Before setting up and running the project on Windows, install:

- **Git** (for version control)
- **Node.js LTS** (for the React + Vite frontend)
- **Python 3.12** (for the FastAPI backend)
- **Docker Desktop** (for running PostgreSQL, backend, and frontend containers)

## How to Run (Windows PowerShell)

1. **Create your local environment file:**
   ```powershell
   Copy-Item .env.example .env
   ```
   Copies the template environment variables into a local `.env` file that Docker Compose reads automatically.

2. **Start Docker Desktop:**
   Open **Docker Desktop** from the Windows Start menu and wait until the bottom-left status says **Engine running**.

3. **Build and start all services (development mode):**
   ```powershell
   docker compose up --build
   ```
   Builds the backend and frontend images, starts PostgreSQL, runs Alembic migrations, and launches the dev servers with hot reload.

4. **Open the application URLs in your browser:**
   - Frontend (System Status): `http://localhost:5173`
   - Backend health check: `http://localhost:8000/api/health`
   - Backend API docs (Swagger): `http://localhost:8000/docs`

5. **View live container logs (in a separate PowerShell window):**
   ```powershell
   docker compose logs -f
   ```
   Streams combined logs from the database, backend, and frontend containers so you can watch requests and errors in real time.

6. **Run backend tests:**
   ```powershell
   docker compose exec backend pytest
   ```
   Runs the automated `pytest` suite inside the running backend container.

7. **Stop the containers:**
   ```powershell
   docker compose down
   ```
   Stops and removes the running containers while keeping your PostgreSQL database data intact.

8. **Reset the database (WARNING: DELETES ALL DATA):**
   ```powershell
   docker compose down -v
   ```
   Stops the containers and **permanently deletes** the `sunocare_pgdata` volume and all stored database data.

9. **Run in production mode:**
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
   ```
   Builds the optimized production nginx frontend (port `80`) and non-reloading backend (port `8000`) in the background without exposing the database port.

## Manual Testing: Patient Dashboard (Windows PowerShell)

To test the `/patient` dashboard counts and recent consultations list with real database rows (replace `patient@example.com` with your registered patient email):

1. **Insert one draft consultation for a patient:**
   ```powershell
   docker compose exec -T db psql -U sunocare -d sunocare -c "INSERT INTO consultations (id, patient_id, status) SELECT gen_random_uuid(), id, 'draft' FROM users WHERE email = 'patient@example.com';"
   ```
   Inserts a single `draft` row into `consultations` linked to that patient's user ID.

2. **Delete that patient's draft consultation(s):**
   ```powershell
   docker compose exec -T db psql -U sunocare -d sunocare -c "DELETE FROM consultations WHERE patient_id = (SELECT id FROM users WHERE email = 'patient@example.com') AND status = 'draft';"
   ```
   Removes the test `draft` row(s) for that patient so the dashboard returns to zero.

## Manual Testing: Doctor Dashboard (Windows PowerShell)

To test the `/doctor` dashboard review queue, activity chart, and draft-exclusion rules (replace `patient@example.com` and `doctor@example.com` with registered emails):

1. **Insert one `submitted` consultation for a patient and doctor with `submitted_at = now()`:**
   ```powershell
   docker compose exec -T db psql -U sunocare -d sunocare -c "INSERT INTO consultations (id, patient_id, doctor_id, status, submitted_at) SELECT gen_random_uuid(), p.id, d.id, 'submitted', now() FROM users p, users d WHERE p.email = 'patient@example.com' AND d.email = 'doctor@example.com';"
   ```
   Inserts a `submitted` consultation so it appears in the doctor's review queue and increments today's activity bar.

2. **Insert one `draft` consultation for the same patient and doctor:**
   ```powershell
   docker compose exec -T db psql -U sunocare -d sunocare -c "INSERT INTO consultations (id, patient_id, doctor_id, status) SELECT gen_random_uuid(), p.id, d.id, 'draft' FROM users p, users d WHERE p.email = 'patient@example.com' AND d.email = 'doctor@example.com';"
   ```
   Inserts a `draft` consultation to verify that drafts are never shown on the doctor dashboard.

3. **Delete all consultations:**
   ```powershell
   docker compose exec -T db psql -U sunocare -d sunocare -c "DELETE FROM consultations;"
   ```
   Clears all test consultations so the dashboard returns to zero.

## Manual Testing: Step 12.5 Voice and Reply Workflow

Use a private test case with no real patient information. Configure a backend STT provider and grant microphone access on `http://localhost:5173`; if STT is not configured, verify that the UI says voice typing is not set up and use the text path instead.

### Three-minute patient recording

1. Open `/start`, choose English, and continue; select the consent checkbox and turn **Let the doctor listen to my recording** on for this test.
2. Tap **Continue**, then **Start speaking**. Speak for about 3 minutes, including a pause longer than half a second after the first 18 seconds; verify a segment boundary and live transcript appear without ending the recording.
3. Tap **Pause**, wait briefly, tap **Resume**, speak again, then tap **Finish**. Verify the timer has no 30-second ceiling, completed parts appear in original order, and any failed part remains visible with **Retry**.
4. Continue to basic details, leave optional profile fields blank, explicitly choose **Not sure** or **None** for allergies/medicines, then review. Confirm the original words remain visible and any English translation is labelled AI-generated.
5. On Review, either finish the **Listen** read-back and tick confirmation, or tick **Send without listening**. Send and keep the access code.
6. As the claiming doctor, open the case and confirm the patient voice player is present because consent was granted. Repeat with listen consent off in a separate test case and confirm no patient voice file is attached.

### Two-minute doctor voice reply

1. Sign in as a doctor, open the submitted patient test case, and claim it.
2. In **Reply to patient**, choose English, Hindi, or Marathi. Tap the doctor voice recorder and speak for about 2 minutes; verify the text appears in ordered parts, then edit the transcript.
3. If the patient language differs and translation is configured, review and edit the labelled AI translation preview. Tick the medical-practitioner attestation and send.
4. Resume the patient session using its access code or open `/track`; verify the doctor-language text, patient-language text, fixed notice, and original doctor voice player. Check slow/normal playback.

### Drawn prescription image

1. On a claimed case, open **Write on screen** in the reply composer; draw using touch or mouse, switch among the three pen colors, try eraser, Undo, and Clear.
2. Select **Use drawing**, tick the attestation, and send the reply.
3. On the patient reply card, open the prescription image; test zoom, download, and print. Also verify the backend rejects a file whose extension says JPEG but whose bytes are not a supported image.

Each recording segment is limited to 28 seconds for STT and each full patient/doctor voice file is limited to 8 MB; the transcription session cap defaults to 120 minutes per consultation. Stored full recordings and reply media are deleted with the consultation after `GUEST_RETENTION_HOURS`.

## Troubleshooting

- **Port already in use (`5173`, `8000`, `5433`, or `80`):** Another app or container is using that port; stop the conflicting app or check what is listening in PowerShell with `Get-NetTCPConnection -LocalPort 8000`.
- **Docker engine not running:** Open Docker Desktop and wait for the engine to finish starting before running `docker compose` commands.
- **WSL 2 not installed or outdated:** Docker Desktop on Windows requires WSL 2; run `wsl --update` in an Administrator PowerShell window and restart your PC if prompted.
- **Database container (`db`) is unhealthy:** Check database logs with `docker compose logs db`, verify `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` in `.env`, or reset a corrupted local volume with `docker compose down -v`.
- **Frontend shows "Backend unreachable":** Confirm the backend container is healthy (`docker compose ps`), check `docker compose logs backend`, and verify `VITE_API_BASE_URL=http://localhost:8000` and `CORS_ORIGINS=http://localhost:5173` in `.env`.
- **Microphone permission denied or no microphone found on `/patient/microphone-test`:** In Chrome or Edge on Windows, click the lock or microphone icon in the address bar, set **Microphone** to **Allow**, and reload. Ensure you are using `http://localhost:5173` (a secure context) and that no other app is exclusively locking your microphone.

## Configuring Sarvam AI (Speech-to-Text)

1. Open your local `.env` file and set `AI_PROVIDER=sarvam` and `SARVAM_API_KEY=<your-sarvam-key>`.
2. Recreate the backend container so it picks up the updated environment variables:
   ```powershell
   docker compose up -d --force-recreate backend
   ```
   Leaving `AI_PROVIDER=none` or `SARVAM_API_KEY` empty keeps the app in **"AI not configured"** fallback mode.

## Customizing Public Content & Images

- **Content files:** Edit `frontend/src/content/site.ts` (site config, image slots, and `team` array), `frontend/src/content/roadmap.ts`, and `frontend/src/content/faq.ts`.
- **Adding licensed photos:** Download free-for-commercial-use photos from Pexels or Unsplash, convert to WebP (`< 200 KB`), place them in `frontend/public/images/` using the filenames listed in [docs/IMAGE_CREDITS.md](docs/IMAGE_CREDITS.md), and record attribution there.

## Documentation

- [Project Rules](docs/PROJECT_RULES.md)
- [Development Progress](docs/PROGRESS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [AI Providers & Language Status](docs/AI_PROVIDERS.md)
- [Healthcare Safety Safeguards](docs/SAFETY.md)
