# SunoCare AI API Reference (Current Source Audit)

> API routes below are mounted by `backend/app/main.py` under `/api`. There is **no registered WebSocket endpoint** in the inspected backend. Unless noted, errors use `{ "detail": string, "errors": [...] }`; validation errors are HTTP 422. Authentication is via HttpOnly cookie, not a bearer token. Endpoint inputs/outputs summarize route declarations and schemas; consult OpenAPI at `/docs` for exact generated fields when the app is running.

## Common errors

- `401`: missing, invalid, expired or revoked session; guest session expired.
- `403`: authenticated but role/ownership is not allowed.
- `404`: resource not found or intentionally hidden from unauthorized user.
- `409`: conflicting lifecycle state, e.g. already claimed or facts unavailable.
- `422`: request/schema validation, unsupported language/capability, invalid upload/input.
- `429`: application or upstream rate limit.
- `502`, `503`, `504`: provider credentials/upstream unavailable, not configured/quota, or timeout.

## Health, language catalog and AI status

| Method + path | Role | Input | Output | Additional errors |
| --- | --- | --- | --- | --- |
| `GET /api/health` | Public | None | `{status, database, ai_provider, ai_configured}` | DB failure is represented by `database: unavailable`; response status remains 200. |
| `GET /api/languages` | Public | None | List of `{code, english_name, native_name, script, status, selectable, cap_stt, cap_translate, cap_tts}` | None expected. |
| `GET /api/ai/status` | Any authenticated user | None | Provider configuration for STT, translation and TTS (availability, provider/model, TTS languages) | `401`. Configuration does not test live credentials. |

## Authentication and guest sessions

| Method + path | Role | Input | Output | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/auth/register` | Public | Register schema: name/email/password/role and remember options | `UserResponse`; sets session cookie | `409` duplicate email; `422`. |
| `POST /api/auth/login` | Public | Email/password/remember | `UserResponse`; sets cookie | `401` bad credentials; `429` failed-attempt lockout; `422`. |
| `POST /api/auth/logout` | Any / cookie optional | None | `{detail}`; clears cookie | No auth dependency. |
| `POST /api/auth/logout-all` | Authenticated | None | `{detail}`; bumps token version and clears current cookie | `401`. |
| `POST /api/auth/change-password` | Doctor | Current and new password | `{detail}`; renews current cookie and revokes prior sessions | `401`, `400` current password wrong, `403` non-doctor, `422`. |
| `GET /api/auth/me` | Authenticated | None | `UserResponse` | `401`. |
| `PUT /api/auth/interface-language` | Doctor | `{language}` selectable language code | `{interface_language}` | `401`, `403`, `422`. |
| `PUT /api/auth/speaking-language` | Doctor | `{language}` in `en-IN`, `hi-IN`, `mr-IN` | `{speaking_language}` | `401`, `403`, `422`. |
| `POST /api/guest/start` | Public | `{language?, website?}` (`website` is honeypot) | `{access_code, expires_at}`; sets guest cookie | `400` honeypot, `429` rate limit, `422`. |
| `POST /api/guest/resume` | Public | `{access_code}` | `{access_code, expires_at}`; sets cookie | `401` invalid/expired code, `429`, `422`. |

## Audio and speech recognition

Multipart inputs use form fields as listed. Audio bytes are normalized in temporary storage for processing; the transcription route returns text and metadata, not stored audio bytes.

| Method + path | Role | Input | Output | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/audio/limits` | Patient | None | `{max_seconds, max_bytes}` | `401`, `403`. |
| `POST /api/audio/check` | Patient | Multipart `audio` | Audio validation/normalization metadata | `401`, `403`, `422` invalid audio, server/tool errors. |
| `POST /api/audio/transcribe` | Patient or Doctor | Multipart `audio`; optional `language`, `consultation_id`, `session_id`, `seq` | `{transcript, empty, language_code, provider, model, request_id, duration_seconds, ai_generated, seq}` | `401`, `403`, `404`, `409` missing language, `422` mismatch/unsupported/invalid audio, `429` limits, `502` provider, `503` not configured, `504` timeout. Doctor must reference their claimed consultation; doctor STT language limited to English/Hindi/Marathi. |

## Translation and read-aloud

| Method + path | Role | Input | Output | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/translate` | Authenticated | `{text, source_language, target_language}` | `{original_text, translated_text, provider, model, ai_generated, warnings}` | `401`, `422` unsupported language/length, `429`, `502`, `503`, `504`. |
| `POST /api/tts` | Authenticated | `{text, language, pace}` | Raw audio bytes (WAV/provider MIME); `X-AI-Generated: true`, `Cache-Control: no-store` | `401`, `422` unsupported language/length, `429`, `502`, `503`, `504`. |
| `POST /api/tts/readback-confirm` | Patient | `{confirmed?: bool}` | `{readback_confirmed_at}` | `401`, `403`; patient role is explicitly required. |

## Patient intake and records

| Method + path | Role | Input | Output | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/intake/draft` | Patient | `IntakeDraftRequest` | `IntakeConsultationResponse` including translation safety warnings | `401`, `403`, `422`. |
| `PUT /api/intake/details` | Patient | `IntakeDetailsPatchRequest` | Updated `IntakeConsultationResponse` | `401`, `403`, `422`. |
| `POST /api/intake/files` | Patient | Multipart `file`, `kind`, optional `doc_date_text` | `ConsultationFileMeta` (201); content stored in Postgres | `401`, `403`, `413`/`422` validation, `429`. |
| `POST /api/intake/audio` | Patient | Multipart `audio`; requires prior consent enforced by service | `ConsultationFileMeta` (201) | `401`, `403`, `422`, `429`. |
| `GET /api/intake/files` | Patient | None | File metadata list for own open draft | `401`, `403`. |
| `DELETE /api/intake/files/{file_id}` | Patient | UUID path | 204 | `401`, `403`, `404`. |
| `POST /api/intake/facts/extract` | Patient | None; reads own draft original transcript | Updated consultation with extracted facts and warning metadata | `401`, `403`; extraction failure is intended to be non-blocking in service. |
| `POST /api/intake/facts/confirm` | Patient | None | Updated consultation with patient confirmation timestamp | `401`, `403`, `409` if facts are absent. |
| `POST /api/intake/submit` | Patient | None | Submitted `IntakeConsultationResponse` | `401`, `403`, `409` invalid lifecycle. |
| `GET /api/intake/status` | Patient | None | Latest status, access code, reply/question fields or empty status object | `401`, `403`. |
| `GET /api/intake/reply` | Patient | None | Original/translated reply, translation failure flag, attached reply file metadata | `401`, `403`; translation failure yields original text plus flag. |
| `GET /api/intake/reply-files/{file_id}` | Patient | File UUID | Original reply attachment bytes, private/no-store response | `401`, `403`, `404`. |
| `GET /api/intake/questions` | Patient | None | Follow-up questions for latest consultation | `401`, `403`. |
| `POST /api/intake/questions/{question_id}/answer` | Patient | `{text}` | Updated question | `401`, `403`, `404`, `422`. |
| `GET /api/patient/dashboard` | Patient | None | Counts and recent consultations scoped to patient | `401`, `403`. |
| `GET /api/patient/profile` | Patient | None | Own profile | `401`, `403`. |
| `PUT /api/patient/profile` | Patient | Profile fields (`full_name`, language, optional DOB) | Updated own profile | `401`, `403`, `422`. |

## Doctor consultation operations

| Method + path | Role | Input | Output | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/doctor/dashboard` | Doctor | None | Privacy-scoped counts, queue/review/activity data | `401`, `403`. |
| `GET /api/doctor/queue?scope=open\|mine\|replied` | Doctor | Optional scope query (default `open`) | Queue-item list; mine/replied are scoped to claiming doctor in service | `401`, `403`, `422`. |
| `GET /api/doctor/consultations/{consultation_id}` | Doctor | Consultation UUID | Detail, original patient content, translation, permitted attachments/facts | `401`, `403`, `404`. Open cases may be inspected before claiming according to service policy. |
| `POST /api/doctor/consultations/{consultation_id}/claim` | Doctor | UUID | Claimed consultation detail | `401`, `403`, `404`, `409` competing claim. |
| `POST /api/doctor/consultations/{consultation_id}/review` | Doctor | `DoctorReviewRequest` | Updated detail | `401`, `403`, `404`, `409`, `422`. |
| `POST /api/doctor/consultations/{consultation_id}/facts/approve` | Doctor | UUID | Updated detail with doctor approval timestamp | `401`, `403`, `404`, `409` if unclaimed/not patient-confirmed. |
| `POST /api/doctor/consultations/{consultation_id}/reply` | Doctor | `DoctorReplyRequest` (typed reply, source language, optional translation confirmation/attachments/advice/follow-up fields) | Updated consultation detail; reply translation stored when available | `401`, `403`, `404`, `409`, `422`, translation/provider failures handled per service. |
| `POST /api/doctor/consultations/{consultation_id}/reply-files` | Doctor | Multipart `file`, `kind` | `ConsultationFileMeta` (201) | `401`, `403`, `404`, `413`/`422`, `429`. Case must be claimed by doctor. |
| `POST /api/doctor/consultations/{consultation_id}/questions` | Doctor | `{text}` | Created question (201; service max 5 per consultation) | `401`, `403`, `404`, `409`, `422`. |
| `GET /api/doctor/consultations/{consultation_id}/files/{file_id}` | Doctor | Consultation UUID and file UUID | Private attachment bytes; `nosniff`, no-store | `401`, `403`, `404`. |

## WebSocket API

**None found.** No `WebSocketRoute`, `@router.websocket`, or equivalent appears in the app's registered backend route code. The architecture statement about WebSockets in product context is future-facing, not current behavior.

## Endpoint inventory caveats

1. OpenAPI from a running application should be used to confirm every schema field and response detail; backend import/inventory execution could not be run in this environment because Python dependency `PyJWT` is missing.
2. Some generated OpenAPI responses omit service-raised status codes unless explicitly declared. The status codes above are a source-level summary, not a complete generated OpenAPI contract.
3. `GET /api/health` returns HTTP 200 even when the DB status field is `unavailable`; deployment health checks currently test only HTTP reachability.
