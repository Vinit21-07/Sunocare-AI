# PostgreSQL integrity and operations

## Normalization and JSONB

Core entities are normalized: users own profiles and consultations; consultations reference patient and optional claiming doctor; files, doctor questions, and audio segment receipts are child rows with cascading foreign keys. Identity and ownership are relational, not duplicated in JSON. JSONB is limited to variable symptom/body-area lists, evolving sectioned `intake_details`, and source-cited `extracted_facts`. Model-level check constraints enforce array/object/array shapes. Those values are not used for ownership joins. Normalize nested objects into child tables if they need stable cross-record queries or relational constraints.

## Constraints, indexes, and data preservation

Migration `0012_postgres_integrity_indexes` is additive. It preflights legacy data and aborts before DDL if a check would reject existing values; it never cleans or deletes rows. New checks cover severity, nonnegative lengths/sizes, and JSON shape. Workload indexes cover the open queue, doctor-owned queues/replies, patient latest-case lookup, guest expiry, consultation files, and questions. Existing FKs and the `(consultation_id, session_id, seq)` unique receipt constraint remain. There is intentionally no one-draft-per-patient unique index: an expired/previous guest session may coexist with a newer one, and the current application resolves the active draft by user ID.

New indexes/checks are mirrored in model metadata. `backend/tests/test_migration_metadata.py` compares the live migrated schema against ORM metadata.

## EXPLAIN ANALYZE (before/after protocol)

Use only a disposable database with representative, synthetic rows. Run `ANALYZE` before each set. Capture both plans before migration `0012`, apply that migration, run `ANALYZE` again, and repeat the exact same statements/settings. Compare actual rows, buffers, and execution time; planner choices vary with row counts and statistics.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, patient_id, patient_language, symptoms, status, submitted_at, created_at
FROM consultations
WHERE status = 'submitted' AND doctor_id IS NULL
ORDER BY submitted_at ASC NULLS LAST, created_at ASC, id ASC LIMIT 51;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, patient_id, patient_language, symptoms, status, submitted_at, created_at
FROM consultations
WHERE doctor_id = '<doctor-uuid>' AND status IN ('submitted', 'reviewed')
ORDER BY submitted_at ASC NULLS LAST, created_at ASC, id ASC LIMIT 51;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM users
WHERE is_guest IS TRUE AND guest_expires_at IS NOT NULL AND guest_expires_at <= now()
ORDER BY guest_expires_at, id;
```

PostgreSQL/Docker was not reachable for this work, so no plan or timing is claimed.

## Transactions, claims, and isolation

The application uses PostgreSQL's default `READ COMMITTED`. Claim uses one conditional `UPDATE ... WHERE status='submitted' AND doctor_id IS NULL RETURNING id`; PostgreSQL serializes updates to the same row, so only one claimant gets a returned ID and others receive HTTP 409. Submit locks the draft row through validation and transition. Reply provider translation runs before acquiring a write lock; after translation the transaction is restarted, the consultation row is locked using `SELECT ... FOR UPDATE`, claim ownership is checked again, reply text and translation are written atomically, then committed. Connection loss is not automatically retried for mutations.

The two-doctor concurrency test uses separate SQLAlchemy sessions/threads and requires a real PostgreSQL instance; it was added but not run here.

## Neon pool and sleeping database

Defaults are small for Neon: pool size 3, max overflow 2, checkout timeout 15 seconds, recycle 300 seconds, connection timeout 10 seconds, `pool_pre_ping=True`, and LIFO reuse. Configure with `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `DB_POOL_TIMEOUT_SECONDS`, `DB_POOL_RECYCLE_SECONDS`, and `DB_CONNECT_TIMEOUT_SECONDS`. Budget `(pool_size + max_overflow) × application process count` against the Neon connection limit. `pool_pre_ping` detects stale idle connections when checked out; recycle limits connection age. If a connection disappears mid-transaction, return an error; do not blindly replay writes. Client retries should first read state to determine whether the operation completed. Sleep/wake behavior needs a live Neon/database test.

## Cursor pagination

`GET /api/doctor/queue?scope=open|mine|replied&limit=50&cursor=...` returns `{items, next_cursor}`; page size is capped at 100. Cursor order includes the timestamp, creation time, and UUID tie-breaker, handles `NULLS LAST`, and is bound to scope and doctor. Every request re-applies role and ownership filters; cursor is opaque pagination state, not authorization. Clients fetch pages until `next_cursor` is null.

## Backup, restore, and deletion

Back up before migrations/retention changes. Store encrypted backups in restricted storage and test restores in isolation:

```powershell
pg_dump --format=custom --no-owner --file=sunocare.dump "$env:DATABASE_URL"
createdb sunocare_restore_test
pg_restore --exit-on-error --no-owner --dbname="$env:RESTORE_DATABASE_URL" sunocare.dump
```

Supply URLs through a secret manager/environment, never source. Securely remove temporary backup files according to policy. A restore was not run because PostgreSQL/Docker was unavailable; commands are instructions, not test evidence.

Guest retention defaults to 72 hours via `GUEST_RETENTION_HOURS`. The expiry purge deletes guest users; `users → consultations → files/questions/audio receipts` cascade via foreign keys. Schedule and monitor the purge. Doctor accounts/cases need a reviewed retention/legal hold policy before deletion. Cascades do not remove existing backups, WAL, exports, or provider data; document and test those separately.
