# SunoCare AI — Clinical Intake Schema Documentation

This document describes every field in the `intake_details` JSONB structure, including types, allowed values, and who can see each field.

The patient main path is voice-first: `transcript_original` preserves the STT result, `transcript_edited` preserves the patient's edits, and the basic profile is collected immediately afterward. Detailed clinical sections and reports remain optional and are only opened from the Review screen.

---

## Schema Version

Current version: `1`

All `intake_details` objects include a `schema_version` key for future migrations.

---

## Section 1: `about_you`

**Who sees it:** Doctor (all fields), Patient (own data).

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `preferred_name` | string \| null | Max 100 chars | No | What the doctor should call the patient |
| `age_years` | integer \| null | 0–120 | No | Patient's age in years |
| `age_group` | string \| null | `child_0_12`, `teen_13_17`, `adult_18_44`, `middle_45_64`, `senior_65_plus`, `prefer_not_to_say` | No | Alternative if exact age unknown |
| `sex` | string \| null | `female`, `male`, `other`, `prefer_not_to_say` | No | Biological sex for clinical relevance |
| `weight_kg` | float \| null | 1–350 | No | Weight in kilograms |
| `height_cm` | float \| null | 30–260 | No | Height in centimeters |
| `callback_consent` | boolean | `true`, `false` | No | Stored in dedicated column, not JSONB |
| `callback_phone` | string \| null | Valid 10-digit Indian mobile | No | Stored in dedicated column; shown only to claiming doctor |

**Callback phone visibility:** Only shown to the doctor who has claimed the consultation, and only when `callback_consent` is `true`.

---

## Section 2: `problem_details`

**Who sees it:** Doctor, Patient.

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `onset` | string \| null | `suddenly`, `slowly`, `not_sure` | No | How the problem started |
| `started_date_text` | string \| null | Max 500 chars | No | Free-text description of when it started |
| `course` | string \| null | `better`, `same`, `worse`, `comes_and_goes`, `not_sure` | No | How the problem is changing |
| `triggers_relief` | string \| null | Max 500 chars | No | What makes it better or worse |
| `similar_before` | string \| null | `yes`, `no`, `not_sure` | No | Has this problem happened before |
| `recent_injury` | string \| null | `yes`, `no`, `not_sure` | No | Recent injury or fall |
| `home_contacts_ill` | string \| null | `yes`, `no`, `not_sure` | No | Anyone at home with same problem |
| `fever_measured` | string \| null | `yes`, `no`, `not_sure` | No | Did patient measure fever |

---

## Section 3: `health_history`

**Who sees it:** Doctor, Patient.

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `conditions_status` | string \| null | `none`, `selected`, `not_sure` | No | Summary status for conditions |
| `conditions` | array of strings | Max 10 items from predefined list | No | Selected health conditions |
| `conditions_other` | string \| null | Max 500 chars | No | Other conditions not in list |
| `past_surgeries` | string \| null | `yes`, `no`, `not_sure` | No | Past surgeries or hospital stays |
| `past_surgeries_text` | string \| null | Max 500 chars | No | Details of surgeries |
| `pregnancy_status` | string \| null | `pregnant`, `breastfeeding`, `neither`, `prefer_not_to_say` | No | Only shown if sex=female and age 12–55 |
| `tobacco` | string \| null | `never`, `smoke`, `chew`, `past`, `prefer_not_to_say` | No | Tobacco use |
| `alcohol` | string \| null | `never`, `sometimes`, `regular`, `prefer_not_to_say` | No | Alcohol use |
| `family_history_status` | string \| null | `none`, `selected`, `not_sure` | No | Summary status for family history |
| `family_history` | array of strings | Max 10 items | No | Family history conditions |
| `family_history_other` | string \| null | Max 500 chars | No | Other family history |

**Predefined conditions list:**
- `diabetes`, `high_bp`, `heart_disease`, `asthma_lung`, `thyroid`, `kidney_disease`, `liver_disease`, `tb`, `epilepsy`, `cancer`, `stroke`, `mental_health`

**Predefined family history list:**
- `diabetes`, `heart_disease`, `high_bp`, `cancer`

---

## Section 4: `medicines_allergies`

**Who sees it:** Doctor, Patient.

### Medicines Status

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `medicines_status` | string \| null | `none`, `taking`, `not_sure` | No | Summary status for medicines |

### Medicine Entry (array item)

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `name` | string | Max 200 chars | Yes | Medicine name as patient says it |
| `dose_text` | string \| null | Max 200 chars | No | Strength or dose as stated |
| `frequency` | string \| null | `once_daily`, `twice_daily`, `three_times_daily`, `as_needed`, `other` | No | How often taken |
| `since_text` | string \| null | Max 200 chars | No | Since when |
| `still_taking` | string \| null | `yes`, `no`, `not_sure` | No | Still taking |
| `kind` | string \| null | `medicine`, `herbal_supplement` | No | Type of medicine |
| `file_id` | string \| null | UUID | No | Photo of medicine strip/bottle |

### Allergies Status

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `allergies_status` | string \| null | `none`, `yes`, `not_sure` | No | Summary status for allergies |

### Allergy Entry (array item)

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `kind` | string \| null | `medicine`, `food`, `dust_pollen`, `other` | No | Type of allergy |
| `substance` | string | Max 200 chars | Yes | What causes the allergy |
| `reaction` | string \| null | `rash`, `swelling`, `breathing_trouble`, `vomiting`, `other`, `not_sure` | No | Reaction type |

---

## Section 5: `readings`

**Who sees it:** Doctor, Patient.

**CRITICAL:** These values are NEVER labeled as normal, high, or low. No color-coding is applied. They are displayed as raw values only.

| Field | Type | Allowed Values | Required | Notes |
|-------|------|----------------|----------|-------|
| `temperature_value` | float \| null | 25–115 | No | Temperature value |
| `temperature_unit` | string \| null | `C`, `F` | No | Celsius or Fahrenheit |
| `pulse_bpm` | integer \| null | 20–300 | No | Pulse in beats per minute |
| `bp_systolic` | integer \| null | 40–300 | No | Blood pressure top number (mmHg) |
| `bp_diastolic` | integer \| null | 20–200 | No | Blood pressure bottom number (mmHg) |
| `spo2_percent` | integer \| null | 30–100 | No | Oxygen saturation percentage |
| `sugar_value` | float \| null | 1–1500 | No | Blood sugar value |
| `sugar_unit` | string \| null | `mg_dl`, `mmol_l` | No | Unit for blood sugar |
| `sugar_timing` | string \| null | `fasting`, `after_food`, `not_sure` | No | When blood sugar was measured |
| `measured_when` | string \| null | `today`, `yesterday`, `earlier`, `not_measured` | No | When readings were taken |

---

## Section 6: Files

**Storage:** PostgreSQL `consultation_files` table (not on disk).

**Who sees it:** Only the doctor who has claimed the consultation. Files are never sent to AI services.

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | Unique identifier |
| `consultation_id` | UUID | Parent consultation |
| `kind` | string | Patient uploads: `blood_test`, `xray_scan`, `old_prescription`, `discharge_summary`, `medicine_photo`, `skin_body_photo`, `other`; consented audio: `patient_voice`; doctor replies: `rx_voice`, `rx_image` |
| `doc_date_text` | string \| null | Optional date text |
| `filename_safe` | string | Server-generated safe filename |
| `mime` | string | `image/jpeg`, `image/png`, `image/webp`, `application/pdf` |
| `size_bytes` | integer | File size in bytes |
| `data` | bytes | Binary content (never exposed in API responses) |
| `created_at` | datetime | Upload timestamp |

**Limits:**
- Max 5 files per consultation
- Max 3 MB per file
- Accepted types: JPEG, PNG, WebP, PDF
- EXIF/GPS data stripped from images
- Encrypted PDFs rejected

Patient `patient_voice` is separate from STT segments: it is stored only after explicit listen consent, accepts WebM/Opus only, and is limited to 8 MB. Doctor `rx_voice` accepts validated WebM, Ogg, MP4, or WAV up to 8 MB; doctor `rx_image` accepts JPEG, PNG, WebP, or PDF up to 5 MB. A doctor reply is limited to 6 files total and 5 images; reply images are re-encoded to strip metadata. Audio segments used for transcription are never stored. None of these media files is sent to any AI provider.

**Retention:** Files are deleted after 72 hours (GUEST_RETENTION_HOURS) along with the consultation.

---

## Doctor Follow-up Questions

**Table:** `doctor_questions`

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | Unique identifier |
| `consultation_id` | UUID | Parent consultation |
| `doctor_id` | UUID | Doctor who asked |
| `question_text` | string | Max 300 chars |
| `answer_text` | string \| null | Max 500 chars |
| `asked_at` | datetime | When question was asked |
| `answered_at` | datetime \| null | When patient answered |

**Limits:** Max 5 questions per consultation.

---

## Doctor Reply Fields

**Stored in:** `consultations` table.

| Field | Type | Notes |
|-------|------|-------|
| `doctor_advice_level` | string \| null | `come_now`, `visit_within_2_3_days`, `routine`, `emergency_go_now`, `not_selected` |
| `doctor_followup_text` | string \| null | Additional follow-up note |
| `doctor_reply_text` | string \| null | Doctor's original reply text in the selected doctor language |
| `doctor_reply_source_lang` | string \| null | Doctor's selected speaking/dictation language |
| `doctor_reply_translated` | string \| null | Doctor-reviewed AI translation for the patient, when configured |
| `doctor_reply_lang` | string \| null | Target language for translation |
| `doctor_attested_at` | datetime \| null | Set only when the doctor confirms the advice attestation |
| `patient_reply_seen_at` | datetime \| null | Set when the patient opens their reply |
| `doctor_reply_notice` | string | Fixed: "Advice written by your doctor. This app does not create or check medicines." |

Doctors must attest: "This is my own advice as a medical practitioner. I understand SunoCare AI does not verify registration or generate prescriptions." The app has no medicine recommendation fields, drug database, search, auto-complete, or interaction checker.

---

## Consent Text

The consent shown to patients must include:

1. Health history collection is optional
2. Self-measured readings are optional
3. Uploaded reports are stored for 72 hours
4. Files are NOT sent to any AI service
5. Only the claiming doctor can see callback phone and files
6. Storing the full patient recording is a separate optional consent (off by default); without it, no full recording is uploaded. Consented recordings and doctor reply audio are deleted with the consultation after `GUEST_RETENTION_HOURS`.

---

## Emergency Rule (Deterministic, No AI)

If the patient selects any of these symptoms OR severity ≥ 8:

**Symptoms:** `chest_pain`, `breathless`, `fainting`, `seizure`, `heavy_bleeding`

**Patient sees:** Persistent amber banner: *"This may need urgent help. Please call 112 or go to the nearest hospital now. You can still send this form."*

**Doctor sees:** Neutral amber chip: *"Patient selected: chest pain / breathless / severe symptom"*

**Note:** This wording needs clinician review before production use. Never says what the problem is.

---

## Explicit None vs Empty vs Not Asked

| State | Display | Storage |
|-------|---------|---------|
| Patient said "None" | "Patient said none" | `status: "none"` |
| Patient said "Not sure" | "Patient not sure" | `status: "not_sure"` |
| Question skipped/not asked | "Not stated" | Field is `null` or missing |
| Empty string | Treated as null | Field is `null` |

---

## API Endpoints

| Method | Endpoint | Who | Description |
|--------|----------|-----|-------------|
| PUT | `/api/intake/details` | Patient | Merge section data into open draft |
| POST | `/api/intake/files` | Patient | Upload file (max 5/consultation) |
| POST | `/api/intake/audio` | Patient | Upload complete WebM/Opus recording only after explicit listen consent |
| DELETE | `/api/intake/files/{id}` | Patient | Delete uploaded file |
| POST | `/api/intake/submit` | Patient | Submit consultation |
| GET | `/api/intake/status` | Patient | Get status and doctor reply |
| GET | `/api/intake/reply` | Patient | Get the latest doctor's reply and reply-file metadata |
| GET | `/api/intake/reply-files/{id}` | Patient | Stream a file for the patient's own replied consultation (`no-store`) |
| POST | `/api/intake/questions/{id}/answer` | Patient | Answer doctor question |
| GET | `/api/doctor/consultations/{id}` | Doctor | Get case sheet data |
| POST | `/api/doctor/consultations/{id}/claim` | Doctor | Claim consultation |
| POST | `/api/doctor/consultations/{id}/review` | Doctor | Save note, mark reviewed |
| POST | `/api/doctor/consultations/{id}/reply` | Doctor | Send reply to patient |
| POST | `/api/doctor/consultations/{id}/reply-files` | Claimed doctor | Upload validated `rx_voice` / `rx_image` media |
| POST | `/api/doctor/consultations/{id}/questions` | Doctor | Ask follow-up question |
| GET | `/api/doctor/consultations/{id}/files/{file_id}` | Doctor | Download file |
