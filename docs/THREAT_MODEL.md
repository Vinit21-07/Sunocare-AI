# SunoCare AI — Threat Model & Security Gaps

## 1. Assets & Trust Boundaries
- **Sensitive patient data:** Original statements, AI translations, `intake_details`, optional `callback_phone`, uploaded reports/photos (`consultation_files` in PostgreSQL), and consent records.
- **Credentials & keys:** Doctor Argon2id password hashes, `BACKEND_SECRET_KEY`, `SARVAM_API_KEY`, `BHASHINI_*` credentials, and `DATABASE_URL`.
- **Trust boundaries:** Browser → Vercel proxy / Nginx → Render / FastAPI → PostgreSQL / AI providers.

## 2. Threats & Mitigations

| Threat | Mitigation in Code |
| --- | --- |
| Broken object-level auth / IDOR | Every patient endpoint scopes to `current_user.id`; every doctor endpoint enforces `require_role("doctor")`, `is_verified`, and ownership (`open` or `doctor_id == current_user.id`); drafts are never visible to doctors. |
| Unverified doctor accessing patient cases | `users.is_verified` + optional `REQUIRE_DOCTOR_INVITE_CODE` / `DOCTOR_INVITE_CODES` and `REQUIRE_DOCTOR_VERIFICATION`; unverified doctors receive empty queues and `403` on case detail/claim/files. |
| Credential stuffing / weak hashes | Argon2id (`argon2-cffi`), timing-equalized dummy verification on login, Render-proxy-aware `X-Forwarded-For` IP extraction in `_client_ip`. |
| Session theft / CSRF | `HttpOnly`, `SameSite=Lax`, `Secure` (prod) JWT cookies; `token_version` revocation (`POST /api/auth/logout-all`); `Origin` validation rejecting cross-site `POST/PUT/PATCH/DELETE` with `403 csrf_origin_rejected`. |
| Malicious uploads / metadata leakage | Magic-byte validation (JPEG/PNG/WebP/PDF only), Pillow re-encode strips EXIF/GPS, encrypted PDF rejection, 3 MB / 5-file limits, private doctor-only download with `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. |
| Audit log leaking medical text | `log_audit_event` (`audit_service.py`) explicitly strips medical/PII keys and stores SHA-256 hashed IPs only. |
| Patient privacy / right to delete | `GET /api/intake/export`, `DELETE /api/intake/data`, versioned `consent_records` with `POST /api/intake/consent/withdraw`, and 72-hour automatic guest purge cascade. |
| Secrets & vulnerable dependencies | `.github/workflows/security-scan.yml` runs Gitleaks, `pip-audit`, and `npm audit --audit-level=high`. |

## 3. Known Gaps (Hackathon Prototype)
- **In-memory rate limiting:** Per-process only; behind multiple Render replicas this should move to Redis.
- **No MFA for doctors:** Doctor accounts currently rely on email + password (plus optional invite code and manual verification).
- **No email verification / password reset flow:** Self-service recovery via signed email links is not yet implemented.
- **No admin UI for verifying doctors:** Verification currently requires updating `users.is_verified` in the database or a manual operator script.
- **CSRF defense uses `Origin` + `SameSite=Lax`:** Adding a double-submit CSRF token header would further harden legacy browsers.
- **No field-level encryption at rest for DB columns:** Relies on managed database disk encryption (Neon/PostgreSQL TLS).
