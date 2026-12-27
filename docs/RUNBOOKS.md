# SunoCare AI — Operations Runbooks

## 1. Deployment Runbook (Vercel + Render + Neon)
1. **Verify CI green:** Confirm `.github/workflows/ci.yml` passes (lint, `tsc -b`, `pytest`, migration drift check, Vite build, Gitleaks).
2. **Back up database:**
   ```powershell
   pg_dump --format=custom --no-owner --file=sunocare_pre_deploy.dump "$env:DATABASE_URL"
   ```
3. **Run migrations against staging first, then production:**
   ```powershell
   alembic -c alembic/alembic.ini upgrade head
   ```
4. **Deploy backend (Render):** Set all env vars from `.env.production.example` in the Render dashboard (`ENVIRONMENT=production`, `COOKIE_SECURE=true`, `TRUST_PROXY_HEADERS=true`, `REQUIRE_DOCTOR_INVITE_CODE=true`, `REQUIRE_DOCTOR_VERIFICATION=true`).
5. **Deploy frontend (Vercel):** Ensure `frontend/vercel.json` proxies `/api/:path*` to the Render backend URL.
6. **Smoke check:** Hit `GET /api/health` (`status: ok`, `database: ok`) and `GET /api/health/metrics`.

## 2. Rollback Runbook
1. **Code rollback:** Promote the previous known-good deployment in Render and Vercel.
2. **Database rollback (only if migration caused the outage):**
   ```powershell
   alembic -c alembic/alembic.ini downgrade -1
   ```
   Or restore from the pre-deploy backup in an isolated database and verify before cutover:
   ```powershell
   pg_restore --exit-on-error --no-owner --dbname="$env:RESTORE_DATABASE_URL" sunocare_pre_deploy.dump
   ```
3. **Verify recovery:** Confirm `/api/health`, doctor login, and guest `/start` work cleanly.

## 3. Incident Response Runbook
1. **Triage:** Check `GET /api/health` and `GET /api/health/metrics` (`uptime_seconds`, `http_errors`, `provider_failures`). Search structured JSON logs by `X-Request-ID` (never print medical text).
2. **Provider outage (Sarvam/Bhashini):** Circuit breakers automatically isolate failing providers. If both fail, the UI falls back to original text, typing, or a human interpreter. Set `AI_PROVIDER=none` to fail fast without timeout delays.
3. **Suspected session compromise:** Increment `users.token_version` (or instruct doctors to click **Sign out everywhere** → `POST /api/auth/logout-all`). Rotate `BACKEND_SECRET_KEY` if signing-key compromise is suspected.
4. **Database sleep / pool exhaustion:** Check Neon compute status and active connections; keep `(DB_POOL_SIZE + DB_MAX_OVERFLOW) * workers` below the Neon limit.
5. **Post-incident:** Document root cause, timeline, and follow-up test in a PR before closing the incident.
