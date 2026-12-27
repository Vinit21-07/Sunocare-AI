# SunoCare AI — Master Prompts

## How to use (developer and coding agent)

1. Save this file as `docs/MASTER_PROMPTS.md`.
2. Tell the agent: **"Read docs/MASTER_PROMPTS.md. Follow the Master Context. Do Prompt 1 only, then stop."**
3. Test the result yourself, commit, then ask for the next prompt.
4. Work on a development branch. Never push to the live branch `step-12-5-snapshot` without testing.

## Master Context (applies to every prompt)

**PRODUCT:** SunoCare AI, a multilingual healthcare communication platform for India. A patient speaks, types or taps symptoms in their own language. A doctor reads them in the doctor's language and replies by text, voice or a photo of a handwritten prescription. The patient receives the reply in their own language. The app never diagnoses, suggests medicines or replaces a clinician or interpreter.

**STACK:** React + TypeScript + Vite + Tailwind; FastAPI + Pydantic + SQLAlchemy + Alembic; PostgreSQL (Docker locally, Neon online); one Docker service on Render serving the site, REST API and WebSocket. REPO: `github.com/Vinit21-07/Sunocare-AI`.

**USERS:** guest patient (no password, access code), doctor (sign-in), later clinic admin.

**DATA:** users, patient profiles, consultations, consultation files, doctor questions, audio segment receipts. Read the models and migrations for exact columns before changing anything.

### Rules

- Read the code first and write a short plan before editing.
- Reuse what works. No rewrites without a reason.
- Every model change needs an additive Alembic migration, tested on an empty database.
- No secrets in code or logs. No fake data, AI output or test results.
- Keep the patient's original words. Label all AI output.
- Run tests and build. Report what works, what fails and what you could not verify.
- Do not push without approval.

### Architecture direction

Browser (REST and WebSocket) → FastAPI (auth, roles, validation, rate limits) → services (intake, consultation, files, records, audit), language engine and job worker → PostgreSQL (records, job queue, translation cache, audit log). Keep one well-structured application; no microservices, Kubernetes or Redis unless justified.

> Audit finding: current source inspected for Prompt 1 has REST routes, with no registered WebSocket, durable worker, translation cache or audit-log model. Treat the intended architecture above as target direction, not an implemented capability. See `ARCHITECTURE.md` and `API.md`.

## Prompt 1: Audit and architecture

Audit the repository without changing behaviour. Produce in `docs/`:

- `ARCHITECTURE.md` with component, sequence and deployment diagrams (Mermaid).
- An ER diagram generated from the real models.
- `API.md` listing every REST and WebSocket endpoint, role, input, output and errors.
- Bugs, dead code, duplicate code and security gaps, ranked by risk.
- Functional and non-functional requirements with measurable targets.

Then fix only the top-ranked bugs, each with a test.
