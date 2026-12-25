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
| Patient communication demo flow | In progress | Guest patient language/consent/voice-or-type/basic-details/review/send/access code; doctor queue/claim/text reply; `/track` reply |
| Automated tests & verification | Done | Frontend build and 69 tests pass; Alembic upgrade and backend pytest pass with 78 passed and 1 skipped |

The demo has no patient login or registration. Its live path is `/start` → `/doctor/login` → `/doctor` → `/track`; the doctor is the only account role. This repository does not implement a WebSocket endpoint—the voice recorder sends client-side segments to `/api/audio/transcribe` over HTTPS. Audio transcription/translation is unavailable unless the backend provider key is configured; typing remains available.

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

## Deploy One Docker Service to Render with Neon

This deployment uses the repository-root `Dockerfile`: Vite builds during the image build, FastAPI serves the built frontend and API from one Render web service, and Neon provides PostgreSQL. Do not select Docker Compose for this deployment. The current voice implementation uploads short chunks to `/api/audio/transcribe` over HTTPS; this repository does not contain a WebSocket endpoint.

1. **Create the Neon database:** Create a Neon project and database, then copy its pooled connection string. Replace the `postgresql://` prefix with `postgresql+psycopg://` and retain Neon’s `sslmode=require` query parameter.
2. **Create the Render service:** Push this repository to GitHub. In Render choose **New → Web Service**, connect the repository and branch, set **Root Directory** to `.`, choose **Docker** as the runtime, and set the Dockerfile path to `./Dockerfile`. Do not add a separate frontend or backend service.
3. **Set Render environment variables** under **Environment** (never commit these values):

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon connection string using `postgresql+psycopg://...` |
   | `BACKEND_SECRET_KEY` | A new random secret (Render’s **Generate** action is suitable) |
   | `ENVIRONMENT` | `production` |
   | `COOKIE_SECURE` | `true` |
   | `GUEST_RETENTION_HOURS` | `72` |
   | `CORS_ORIGINS` | Your exact `https://<service-name>.onrender.com` origin |
   | `AI_PROVIDER` | `sarvam` to enable voice/translation/TTS, otherwise `none` |
   | `SARVAM_API_KEY` | Secret from the provider, only when `AI_PROVIDER=sarvam` |

   Leave `VITE_API_BASE_URL` empty for the same-origin deployment; do not set it to `localhost`. Render supplies `PORT`; the container listens on it and applies Alembic migrations during startup.
4. **Set health check and deploy:** In Render’s service settings set **Health Check Path** to `/api/health`, save changes, and deploy. Wait for the service to become **Live**.
5. **Verify the live service:** Open `https://<service-name>.onrender.com/api/health`, `/home`, `/start`, and `/doctor/login`. With a valid `SARVAM_API_KEY`, run a patient voice submission, sign in as a doctor, claim and reply to it, then check the patient reply at `/track`. Without the provider key, confirm the patient can use the typed fallback instead.

Neon and Render secrets belong only in their respective environment-variable dashboards. Do not put database URLs or provider keys into Vite build variables, frontend code, or repository files.

## Manual Demo Walkthrough

Use only non-identifying demo words; do not create fake database rows or enter real patient information. Patients do not sign in.

1. Open `/`, tap **I am a patient**, and choose English, Hindi, or Marathi. The guest session is created after the language choice; no patient password, account, or email is requested.
2. Read the short consent. The full-recording listen option is off by default; leave it off unless demonstrating its separate consent behavior. Continue to **Speak**; if a provider key is unavailable, choose **Type instead**.
3. Enter a short non-identifying example statement, continue, and verify **Basic details** follows immediately. Try “I do not know” for weight/height; choose explicit allergy and medicine statuses; optionally enter a temperature with an explicit unit and blood pressure, or select **Don’t know / did not measure**.
4. Review the original words and any translation labelled AI-generated, check the patient-reported badge and every profile/reading summary, then use read-back or **Send without listening**. Send and keep the large access code.
5. Open `/doctor/login`, sign in to a doctor account (or use the **Create account** tab for a demo doctor), open the queue, claim the case, and review original words, labelled translation, and basic details.
6. Type a short text reply, preview its labelled translation if configured, attest that it is your own advice, and send. Open `/track`, enter the access code, and verify the reply and fixed doctor-note notice.

This repository currently uses REST chunk transcription, not WebSocket. With `AI_PROVIDER=none`, voice-to-text and translation report unavailable and the typing path is the working fallback; configure the server-side Sarvam key to demonstrate those providers. The app does not diagnose, suggest medicines, or interpret readings.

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
