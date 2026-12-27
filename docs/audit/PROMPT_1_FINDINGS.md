# Prompt 1 — Ranked Audit Findings and Requirements

**Audit date:** 2026-12-26. **Scope:** source/configuration inspection; no behavior changes or model changes made as part of this documentation pass.

## Risk-ranked findings

Ratings are qualitative based on source evidence. They are not penetration-test conclusions. “Top-ranked” means the highest priority to validate/fix next; this pass did not change behavior because there was not enough runtime/database validation to safely alter security or lifecycle behavior.

| Rank | Severity | Area | Evidence / risk | Recommended verification or remediation |
| --- | --- | --- | --- | --- |
| 1 | High | Guest data deletion / retention | Expired guest purge is best-effort at startup and in an in-process hourly task. Both paths swallow all exceptions (`backend/app/main.py`). A restart/repeated DB outage can delay cleanup, and multiple replicas duplicate the timer. Files are in PostgreSQL and cascades depend on purge behavior. | Add observable purge failures/metrics and a durable scheduled cleanup strategy; test expired-user → consultation/file/question/receipt cascades on fresh PostgreSQL and test retry/restart behavior. Avoid logging personal content. |
| 2 | High | Health check semantics | `/api/health` returns HTTP 200 even if PostgreSQL query fails (`backend/app/main.py`). Compose backend health check only tests HTTP success. Deployment can mark a DB-broken service healthy. | Decide liveness vs readiness endpoints. Make readiness return non-2xx on DB unavailability; test DB down and DB restored, and keep liveness independent if required. |
| 3 | High | Rate limiting across deployment | Login, upload, STT, translation, TTS and guest limits are in-memory per process (`backend/app/core/rate_limit.py`). Limits reset at restart and do not coordinate across replicas. | Document single-instance limitation or use a shared durable limiter only when justified; test concurrency and multi-instance semantics before production scaling. |
| 4 | High | Browser/session CSRF posture | Auth uses credentialed cookies with `SameSite=Lax`; mutating routes use cookie auth. No CSRF token/origin guard was found in the inspected middleware/dependencies. SameSite helps but is not a complete explicit CSRF policy for every deployment/browser/proxy scenario. | Threat-model allowed origins and same-site hosting; enforce origin/CSRF strategy for state-changing authenticated routes; add tests for cross-site requests and production cookie flags. |
| 5 | High | File privacy and upload handling | File bytes are stored in the PostgreSQL consultation row and downloads are private route responses (`no-store`, `nosniff`), which is positive. However, multipart request-size limits at reverse proxy/app ingress and authorization/sanitization coverage need deployment-level verification; file payloads can increase DB backup/storage exposure. | Test MIME/content validation, image metadata stripping, per-owner/claiming-doctor authorization, route IDOR, maximum body size under ASGI/proxy, deletion cascades, backup retention and private caching. |
| 6 | Medium-High | Doctor fact approval / workflow gates | Routes exist for patient confirmation and doctor approval; persistence timestamps live on consultation. Submission/review/reply state invariants must be verified together, including whether approval is required before reply and who can approve. | Add lifecycle/authorization matrix tests for draft, submitted, claimed, confirmed, approved, replied; ensure only claiming doctor can approve. |
| 7 | Medium | Read-back confirmation role | Initially the route used generic `get_current_user`, then called `get_or_create_open_draft`, with no patient-role dependency. Fixed in this audit to require patient role; doctor-role regression test added but not executed here because pytest is unavailable. | Keep the route-level 403 test in backend CI and verify fresh PostgreSQL fixtures. |
| 8 | Medium | Language/provider contract drift | Language catalog exposes 23 options and capability flags, but doctor dictation STT route restricts to three languages. Catalog/config support does not prove live operation. | Generate an endpoint-derived provider/language test matrix; verify each capability against current provider docs and live credentials without fabricating output. Clearly separate UI availability from provider availability. |
| 9 | Medium | AI translation fallback/privacy | Reply translation is asynchronous at fetch time and then persisted on consultation. Need verify cache key invalidation when source reply/languages change, duplicate concurrent translation calls, and fallback language labels. | Add tests for provider outage, language changes, source edits, concurrent requests, and original text always visible. Consider unique/cache table only if real load requires it. |
| 10 | Medium | API contract completeness | Some routes raise status codes not explicitly declared in decorator metadata; docs/OpenAPI can understate errors. Runtime OpenAPI endpoint inventory could not be executed because `PyJWT` is missing from active environment. | Generate and snapshot OpenAPI in backend CI using the project dependency set; explicitly document expected errors/responses. |
| 11 | Low-Medium | Dead/duplicate code and stale documentation | `docs/ARCHITECTURE.md` previously described most capabilities as planned despite their implementation, and the Master Context claims WebSocket/worker/cache/audit architecture that is not currently registered/modelled. | Keep current-state architecture and target state distinct (updated by this audit); identify duplicate/unused symbols with static tooling before deletion. |

## Dead code / duplication assessment

- No code was deleted. A reliable unused-code determination requires running Python/TypeScript static analysis and examining dynamic imports, provider factories, and test-only entry points.
- `backend/app/main.py` has two broad exception catches that silently discard guest purge failures; this is risk, not dead code.
- API schemas and frontend API types are maintained in different languages. Contract drift is a duplication risk; OpenAPI generation/type generation is a possible future improvement, not performed here.
- Some doctor patient-record copy is inline English in `DoctorDashboardPage.tsx`, while `doctorUi.ts` holds most doctor dictionary values; it is duplicated localization policy, not confirmed dead code.
- Existing `docs/ARCHITECTURE.md` was stale and marked implemented stack/API as planned. Replaced with a source-checked current architecture; target statements were retained in `MASTER_PROMPTS.md` as direction.

## Functional requirements and measurable acceptance targets

| ID | Requirement | Acceptance target |
| --- | --- | --- |
| F-01 | Guest patient can start/resume with an access code and selected language. | 100% of automated lifecycle tests pass for start, resume, expiry, invalid code and cookie renewal; no password required for guest. |
| F-02 | Patient original words persist unchanged beside any transcript edit/translation. | API and DB integration tests prove byte-for-byte original text retention after edits and translation-provider failure. |
| F-03 | Intake works by supported text, voice and picture/tap paths and converges on one review/submit lifecycle. | Each mode submits through the same consultation state transitions; automated route/component tests cover all listed modes. |
| F-04 | Doctor sees open cases in a shared queue, can claim atomically, and accesses only their own claimed cases afterward. | Two-doctor race test yields exactly one successful claim; every case/file/question endpoint returns no data to another doctor. |
| F-05 | Patient receives doctor text in their selected language with original text retained and failure surfaced. | Translation success/failure tests prove original is always returned; generated content is labelled and carries target language metadata. |
| F-06 | Reply audio/image is preserved as original; prescription image is never sent to AI/OCR/translation. | Upload/service tests assert no image bytes enter any provider call; authorized patient/claiming doctor can fetch, other principals cannot. |
| F-07 | Patient and doctor-confirmed facts are source-grounded and timestamped. | Every accepted fact quote is an exact substring of source; invalid quote rejected; unmentioned field represented “Not stated”; separate timestamps verified. |
| F-08 | Guest data and attached files are deleted within configured retention after expiration. | Fresh-Postgres integration test verifies all associated rows and bytes are gone within one configured purge interval plus 15 minutes; purge failures alert. |
| F-09 | Language options show honest capability/support and unsupported read-aloud is text-only. | Automated catalog coverage test for all 23 configured languages; live provider results recorded per language/capability, with no fabricated pass. |
| F-10 | Emergency route 112 remains visible and actionable. | Patient UI accessibility test asserts visible emergency wording and `tel:112` link on every patient flow entry/reply state. |

## Non-functional requirements and measurable targets

| ID | Requirement | Target |
| --- | --- | --- |
| N-01 Availability | Health endpoints distinguish process liveness from DB readiness. | Readiness reflects DB outage within 5 seconds; deployment health checks fail closed for required dependencies. |
| N-02 Performance | Common non-AI REST calls. | p95 < 500 ms at 50 concurrent active sessions against production-like DB; provider calls measured separately with explicit timeout. |
| N-03 Privacy | Access controls for consultations and files. | 100% authorization tests pass for patient ownership, claiming doctor, other doctor, expired guest, and deleted consultation. No file URLs public or cacheable. |
| N-04 Security | Session cookies, credential protection, validation and rate controls. | Production cookies Secure + HttpOnly + SameSite; CSRF/origin tests pass; no default secret; high-risk dependency and container scans have no unresolved critical/high finding. |
| N-05 Reliability | Migrations and recovery. | Every additive migration upgrades an empty PostgreSQL DB and a previous supported schema; downgrade behavior documented/tested where safe. |
| N-06 Observability | Errors and provider outcomes. | Purge, auth throttling, provider errors and readiness failures produce redacted structured metrics/logs; zero patient transcript/file content in logs. |
| N-07 Accessibility | Keyboard and screen-reader access. | WCAG 2.2 AA review for key patient/doctor flows; all controls keyboard reachable, visible focus, semantic names and status announcements. |
| N-08 Localization | Patient fixed UI and speech labels. | Translation-key completeness test; no unintended English strings in reviewed patient UI for shipped locales; html `lang` and direction match locale. |
| N-09 Capacity | File storage and DB backups. | Maximum upload size enforced at app and ingress; PostgreSQL size/backup/restore SLO defined before production. |
| N-10 Deployment | Single-app production image and migrations. | CI builds production image, runs fresh DB migrations, smoke-tests health/API/static SPA route, and verifies rollback plan before release. |

## Verification limits of this audit

- No backend test suite or real PostgreSQL migration run was completed in this workspace; runtime import failed because the active Python environment lacks `PyJWT`, and Docker engine access was unavailable in the prior validation attempt.
- No browser-driven visual audit, production deployment, live Sarvam call, penetration test, or end-to-end patient→doctor→patient run was completed.
- One high-confidence authorization fix was made during Prompt 1: `/api/tts/readback-confirm` now requires the patient role. Added `backend/tests/test_readback_confirm_role.py` asserting a doctor receives 403 and no row is created. The test could not be executed because this environment has no `pytest` and backend dependencies are incomplete; Python compileall passed. The route fix is therefore code-reviewed but not integration-verified.
- The other higher-ranked findings require deployment/security decisions and fresh-DB testing before implementation.
