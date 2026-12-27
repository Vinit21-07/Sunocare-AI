# SunoCare AI — Current Architecture

> **Scope:** This document describes the repository as inspected on 2026-12-26. It is not a target-state design. WebSocket transport, job worker, translation cache and audit-log tables were not found in the current application.

## Components

```mermaid
graph TD
    Patient[Patient browser: React + TypeScript + Vite] -->|HTTPS REST, cookie auth| API[FastAPI application]
    Doctor[Doctor browser: React + TypeScript + Vite] -->|HTTPS REST, cookie auth| API
    API --> Auth[Auth and role dependencies]
    API --> Services[Intake, doctor, files, profiles and dashboard services]
    Services --> DB[(PostgreSQL: SQLAlchemy models)]
    API --> STT[Speech provider adapter]
    API --> TR[Translation provider adapter]
    API --> TTS[Text-to-speech provider adapter]
    STT --> Sarvam[Sarvam AI, when configured]
    TR --> Sarvam
    TTS --> Sarvam
    API --> SPA[Built Vite assets served by FastAPI in the root production image]
```

The local `docker-compose.yml` runs separate `db`, `backend` and `frontend` services. The root `Dockerfile` is a separate production path: it builds Vite assets, copies them into the Python image, runs Alembic upgrade, then starts Uvicorn. The repo does not contain a separate worker or WebSocket router. Expired guest cleanup runs as an in-process startup purge and hourly asyncio task.

## Request sequences

### Patient intake and reply

```mermaid
sequenceDiagram
    actor P as Patient
    participant UI as React patient UI
    participant API as FastAPI REST
    participant S as Intake / provider services
    participant DB as PostgreSQL
    participant D as Doctor UI
    P->>UI: Select language; enter, speak, or tap information
    UI->>API: POST /api/guest/start
    API->>DB: Create guest user and session/access code
    API-->>UI: HttpOnly cookie and access code
    UI->>API: Save draft, upload files, request STT/translation as applicable
    API->>S: Validate, persist and call configured provider
    S->>DB: Store consultation and file bytes
    UI->>API: Confirm facts/read-back and submit
    API->>DB: Mark consultation submitted
    D->>API: Read queue and claim consultation
    API->>DB: Bind consultation to claiming doctor
    D->>API: Send text/reply files
    API->>S: Translate text when configured
    S->>DB: Store original and translated reply/file references
    P->>API: Fetch latest patient reply
    API-->>UI: Original, translated text/failure state and authorized file metadata
```

The exact UI capabilities vary by provider configuration and language. API documentation below records implemented routes, not a guarantee of provider or end-to-end availability.

### Doctor case ownership

```mermaid
sequenceDiagram
    actor Dr as Doctor
    participant UI as Doctor UI
    participant API as FastAPI
    participant DB as PostgreSQL
    Dr->>UI: Open consultation from shared open queue
    UI->>API: POST /api/doctor/consultations/{id}/claim
    API->>DB: Atomically claim if still open
    DB-->>API: Claimed by doctor ID
    API-->>UI: Consultation details
    UI->>API: Subsequent detail, file, question or reply requests
    API->>DB: Verify account is claiming doctor
    API-->>UI: Authorized case data
```

## Data model (from current SQLAlchemy models)

```mermaid
erDiagram
    USERS ||--o| PATIENT_PROFILES : has
    USERS ||--o{ CONSULTATIONS : patient_id
    USERS o|--o{ CONSULTATIONS : doctor_id
    CONSULTATIONS ||--o{ CONSULTATION_FILES : attachments
    CONSULTATIONS ||--o{ DOCTOR_QUESTIONS : follow_up
    USERS ||--o{ DOCTOR_QUESTIONS : doctor_id
    CONSULTATIONS ||--o{ AUDIO_SEGMENT_RECEIPTS : idempotency_receipts

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        enum role
        boolean is_active
        boolean is_guest
        datetime guest_expires_at
        string access_code UK
        string speaking_language
        string interface_language
        integer token_version
        datetime terms_accepted_at
        datetime created_at
        datetime updated_at
    }
    PATIENT_PROFILES {
        uuid user_id PK, FK
        string preferred_language
        date date_of_birth
        datetime created_at
        datetime updated_at
    }
    CONSULTATIONS {
        uuid id PK
        uuid patient_id FK
        uuid doctor_id FK
        enum status
        string access_code
        string patient_language
        text transcript_original
        text transcript_edited
        text translation_en
        text translation_provider
        jsonb symptoms
        jsonb body_areas
        text duration_text
        integer severity
        text allergies_text
        text medicines_text
        string helper_role
        datetime consent_at
        boolean voice_listen_consent
        integer audio_segment_seconds
        jsonb intake_details
        string callback_phone
        boolean callback_consent
        text doctor_note
        string doctor_advice_level
        text doctor_followup_text
        text doctor_reply_text
        text doctor_reply_translated
        string doctor_reply_lang
        string doctor_reply_source_lang
        datetime doctor_attested_at
        datetime patient_reply_seen_at
        datetime replied_at
        datetime claimed_at
        datetime readback_confirmed_at
        jsonb extracted_facts
        datetime patient_facts_confirmed_at
        datetime doctor_facts_approved_at
        datetime submitted_at
        datetime created_at
        datetime updated_at
    }
    CONSULTATION_FILES {
        uuid id PK
        uuid consultation_id FK
        string kind
        string doc_date_text
        string filename_safe
        string mime
        integer size_bytes
        bytes data
        datetime created_at
    }
    DOCTOR_QUESTIONS {
        uuid id PK
        uuid consultation_id FK
        uuid doctor_id FK
        text question_text
        text answer_text
        datetime asked_at
        datetime answered_at
    }
    AUDIO_SEGMENT_RECEIPTS {
        uuid id PK
        uuid consultation_id FK
        string session_id
        integer seq
        integer duration_seconds
        text transcript
        datetime created_at
    }
```

Relationship endpoints and delete behavior above reflect model foreign keys. `ConsultationFile` currently has `consultation_id` but no explicit ORM relationship; attachment authorization is implemented in service/query logic.

## Deployment

```mermaid
graph LR
    Browser[Browser] -->|HTTPS| Render[Render service / root Dockerfile]
    Render --> FastAPI[FastAPI + Uvicorn]
    FastAPI --> Assets[Vite dist served by FastAPI]
    FastAPI -->|SQLAlchemy| Neon[(Neon PostgreSQL)]
    FastAPI -->|HTTPS provider calls| Sarvam[Sarvam AI]
    Dev[Local developer] --> Compose[Docker Compose]
    Compose --> LocalDB[(PostgreSQL 16)]
    Compose --> LocalAPI[Backend container]
    Compose --> LocalUI[Frontend container]
```

The repository contains Docker configuration for these modes; successful deployment or production configuration is not asserted here. Root production Docker startup applies migrations before serving traffic, so migration duration/failure can affect service availability.

## Limitations visible in the implementation

- REST routes only; no application WebSocket endpoint, job worker, translation cache, or audit log is currently registered/modelled.
- Provider capability flags are configuration/catalog data; they do not establish live provider success.
- Guest cleanup is best-effort and runs in-process; it is not a durable scheduled job across restarts or multiple instances.
- Rate limiters are in-memory and per process, so they do not coordinate across multiple replicas/restarts.
- The doctor dictation language endpoint and STT branch currently restrict doctor dictation to English, Hindi and Marathi.
- Doctor interface language accepts selectable catalog languages; UI coverage is not equivalent to complete doctor-side localization.

See [`API.md`](API.md) for endpoint contracts and [`MASTER_PROMPTS.md`](MASTER_PROMPTS.md) for the supplied workflow/context.