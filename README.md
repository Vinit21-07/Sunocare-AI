# SunoCare AI — An Inclusive Multilingual Healthcare Communication Platform for India

SunoCare AI is an inclusive multilingual healthcare communication and documentation assistant designed to bridge language barriers between patients and doctors in India. It helps patients record their symptoms in their preferred language, translates and structures key clinical details with full transparency and patient confirmation, and enables doctors to review, edit, and reply in a language the patient can understand and hear—while strictly acting as a documentation aid rather than a medical diagnostic tool.

## Project Status

| Area | Status | Notes |
| --- | --- | --- |
| Project scaffold & documentation | Done | Initial repository structure, rulebook, and docs created |
| Docker & dev environment | In progress | FastAPI, React, PostgreSQL, and Docker Compose setup |
| Frontend design system & landing page | Done | Tailwind v4 theme, UI components, `/design-system`, and landing page |
| Authentication & roles | In progress | Argon2id registration/login, HttpOnly JWT cookies, and role guards |
| Voice recording & audio pipeline | Not started | — |
| Speech-to-text, translation & TTS | Not started | — |
| AI symptom intake & structured reports | Not started | — |
| Doctor review & consultation history | Not started | — |
| Automated tests & verification | Not started | — |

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

## Troubleshooting

- **Port already in use (`5173`, `8000`, `5433`, or `80`):** Another app or container is using that port; stop the conflicting app or check what is listening in PowerShell with `Get-NetTCPConnection -LocalPort 8000`.
- **Docker engine not running:** Open Docker Desktop and wait for the engine to finish starting before running `docker compose` commands.
- **WSL 2 not installed or outdated:** Docker Desktop on Windows requires WSL 2; run `wsl --update` in an Administrator PowerShell window and restart your PC if prompted.
- **Database container (`db`) is unhealthy:** Check database logs with `docker compose logs db`, verify `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` in `.env`, or reset a corrupted local volume with `docker compose down -v`.
- **Frontend shows "Backend unreachable":** Confirm the backend container is healthy (`docker compose ps`), check `docker compose logs backend`, and verify `VITE_API_BASE_URL=http://localhost:8000` and `CORS_ORIGINS=http://localhost:5173` in `.env`.
- **Microphone permission denied or no microphone found on `/patient/microphone-test`:** In Chrome or Edge on Windows, click the lock or microphone icon in the address bar, set **Microphone** to **Allow**, and reload. Ensure you are using `http://localhost:5173` (a secure context) and that no other app is exclusively locking your microphone.

## Documentation

- [Project Rules](docs/PROJECT_RULES.md)
- [Development Progress](docs/PROGRESS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [AI Providers & Language Status](docs/AI_PROVIDERS.md)
- [Healthcare Safety Safeguards](docs/SAFETY.md)
