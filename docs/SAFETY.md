# SunoCare AI — Healthcare Safeguards

SunoCare AI is built to help patients and doctors understand each other across language barriers—not to replace clinical judgment.

## What SunoCare AI Is (and Is Not)

- **It IS** a multilingual communication and documentation assistant.
- **It IS NOT** a doctor, diagnostic system, or prescribing tool.
- It **never diagnoses** conditions and **never recommends or prescribes** any medication.

## How We Protect Patients and Clinicians

1. **The patient's exact words are always kept:** Every consultation preserves the patient's original statement alongside any translation or summary, so nothing is lost in translation.
2. **AI output is always clearly labelled:** Translations and structured symptom summaries produced by AI are marked as **AI-generated**, so doctors and patients always know what came from the AI versus what the patient directly said.
3. **No guessing or filling in blanks:** If a patient did not mention something (such as an allergy, medication, or duration), the system records it as **"not stated"**. It never invents symptoms, medicines, allergies, or facts.
4. **Uncertainty is highlighted, not hidden:** If information is unclear, incomplete, or contradictory, the system flags it for review.
5. **Patients confirm before sharing:** Patients are asked to review and confirm important details in their own words before the report is finalized.
6. **Doctors stay in full control:** Doctors can review, edit, and correct every part of the intake report and respond in their own words, which are then translated and read aloud for the patient.
7. **Privacy and data protection:** Patient audio, transcripts, and health records are treated as sensitive personal data, kept behind authenticated access controls, and never exposed in client-side code or public repositories.
8. **Honest about language support:** We only claim a language works after it has been implemented and tested.
9. **Translation safeguards:** All AI translations are labelled *"AI-generated translation. May contain errors. Check important details such as medicines, doses, allergies and numbers."* Original text is always preserved unchanged, and a deterministic check flags `numbers_may_have_changed` if any source number is missing in the output.
10. **Patient-first guest access & 72-hour retention:** Patients never need an account, password, or email. They enter via an ephemeral guest session and receive an 8-character `XXXX-XXXX` access code to check their doctor's reply. Guest records and consultations are automatically purged after `GUEST_RETENTION_HOURS` (default `72` hours).
11. **Emergency notice & neutral urgent-symptom highlight:** A persistent `"Emergency? Call 112 now"` notice is shown on the patient intake wizard and public utility bar. If a patient selects `chest_pain`, `breathless`, `fainting`, `seizure`, or `heavy_bleeding`, or reports severity 8–10, a neutral amber banner appears (*"This may need urgent help. Please call 112 or go to the nearest hospital now. You can still send this form."*) without making any diagnosis. The doctor view shows a neutral amber highlight (*"Patient selected: chest pain / breathless / severe symptom"*) without any diagnosis.

12. **Text-to-Speech and read-back rules:**
    - Audio **never starts automatically**. The patient must tap "Listen" explicitly.
    - The spoken text is built **only from what the patient entered** using label maps. Nothing is added, rephrased, or interpreted.
    - The read-back is offered on the review screen before submitting. Playback must finish before the patient can confirm listening; the patient can return to edit or explicitly tick "Send without listening". The Send button stays disabled until one of these choices is made.
    - Readings values are read as plain numbers with units only — no "normal", "high", or "low" language is ever spoken.
    - Doctor replies are read back using the translated text (patient's language) when available, falling back to English.
    - Device `speechSynthesis` is used as a fallback when the backend TTS is not configured. If no matching voice exists, the message "Audio is not available for this language yet." is shown — no fake or incorrect audio is played.
    - STT segment audio is temporary: each independent segment is sent to the configured STT provider and the server discards its temporary normalized file after the request; segment audio bytes are never stored in the database.
    - A patient's complete WebM/Opus recording is stored only after the patient explicitly enables "Let the doctor listen to my recording". It is limited to 8 MB, is not sent to any AI provider, and is deleted with the consultation after `GUEST_RETENTION_HOURS` (default 72 hours). With consent off, the complete recording is never uploaded.
    - A doctor's complete voice reply is stored as `rx_voice` (up to 8 MB) so the patient can play the doctor's original voice. The audio itself is never sent to an AI provider; only separate temporary STT segments are transcribed.
13. **Long recording and doctor reply safeguards:**
    - Browser recording uses one microphone stream and independent short files, cut at silence after 18 seconds or forcibly at 26 seconds. A failed transcription remains visible for retry; no segment text is silently dropped.
    - STT is capped at `AUDIO_SEGMENT_MAX_SECONDS` (default 28 seconds) per request, and the per-consultation session cap is `AUDIO_SESSION_MAX_MINUTES` (default 120; `0` disables the cap). Exceeding it stops transcription with a clear message.
    - Doctors must attest that a reply is their own advice. SunoCare AI does not verify registration or generate prescriptions. The patient notice is: "Advice written by your doctor. This app does not create or check medicines." There is no drug database, medicine search, auto-complete, or interaction checker.
