# SunoCare AI — Development Progress

> This file must be updated at the end of every future task.
> Allowed statuses: `Not started` | `In progress` | `Done` | `Blocked`

| Done | Step | Task | Status | Notes |
| --- | --- | --- | --- | --- |
| - [x] | 1 | Project scaffold | Done | Git repo, folder structure, root files, and docs created |
| - [x] | 2 | Docker and dev environment | Done | FastAPI, React, PostgreSQL, and Docker Compose verified |
| - [x] | 3 | Frontend design system | Done | Tailwind v4 theme, UI components, gallery, and Vitest tests |
| - [x] | 4 | Landing page | Done | Responsive landing page, /status, and design system routes |
| - [x] | 5 | Registration, login, roles | Done | Argon2id auth, HttpOnly JWT cookie, /register, /login, role guards |
| - [x] | 6 | Patient dashboard | Done | Consultations table, /api/patient/dashboard, AppShell, /patient |
| - [x] | 7 | Doctor dashboard | Done | submitted_at migration, /api/doctor/dashboard, Recharts activity, /doctor |
| - [x] | 8 | Patient profile and language selection | Done | languages.py, patient_profiles, /api/patient/profile, /patient/profile |
| - [x] | 9 | Voice recording and audio handling | Done | ffmpeg audio_service, /api/audio/check, VoiceRecorder, /patient/microphone-test |
| - [x] | 9.5 | Visual design upgrade | Done | Plus Jakarta Sans, mesh/gradient surfaces, split auth, upgraded dashboards |
| - [x] | 9.6 | Multi-page public website | Done | PublicLayout, 10 lazy-loaded pages, public /api/languages, SEO & tests |
| - [x] | 10 | Speech-to-text | Done | STTProvider interface, SarvamSTTProvider, /api/audio/transcribe, Voice check |
| - [x] | 11 | Marathi-English translation | Done | TranslationProvider, SarvamTranslationProvider, /api/translate, TranslationPanel |
| - [x] | 11.5 | Patient-first guest access & 3D redesign | Done | Ephemeral guest sessions (/start, /track), doctor queue/detail, 3D orb hero |
| - [x] | 11.6 | Role chooser, persistent doctor auth & split-screen login | Done | RoleChooserPage (/), DoctorLoginPage (/doctor/login), token_version, 30d sliding cookie |
| - [x] | 11.7 | Clinical-style patient intake & doctor case sheet | Done | 6-section intake wizard, doctor case sheet with print, files in Postgres, doctor questions, emergency rule |
| - [x] | 12 | Text-to-speech | Done | TTSProvider interface, SarvamTTSProvider (bulbul:v3), /api/tts, ListenButton, read-back gate on review step |
| - [ ] | 12.5 | Voice-first unlimited patient/doctor workflow | In progress | Chunked STT, consent-gated full patient audio, doctor text/voice/image reply, attestation and patient reply card; frontend build + 62 tests pass. 13 focused backend tests were previously recorded as passing; full pytest, Alembic migration, and manual device workflows remain unverified here because Docker Desktop is unavailable and host pytest/ffmpeg are absent. |
| - [ ] | 13 | AI symptom intake workflow | Not started | |
| - [ ] | 14 | Structured patient reports | Not started | |
| - [ ] | 15 | Patient confirmation | Not started | |
| - [ ] | 16 | Doctor dashboard connected to backend data | Not started | |
| - [ ] | 17 | Consultation history | Not started | |
| - [ ] | 18 | Validation, error handling, security | Not started | |
| - [ ] | 19 | Test all workflows | Not started | |
| - [ ] | 20 | Full Docker Compose verification | Not started | |
