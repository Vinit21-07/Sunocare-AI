# SunoCare AI — Project Rules

This is the permanent rulebook that every future task in this repository must follow.

---

## 1. Healthcare Safeguards

1. **Communication and documentation assistant only:** SunoCare AI is a communication and documentation assistant, **NOT a doctor**.
2. **No diagnosis:** The system must never diagnose any medical condition.
3. **No medication advice:** The system must never recommend, prescribe, or suggest medication or dosages.
4. **Preserve original statements:** Always preserve the patient's original spoken/written statement verbatim alongside any translation or summary.
5. **Label all AI outputs:** Always clearly label AI-generated translations and AI-extracted information as **AI-generated**.
6. **Flag uncertainty and contradictions:** Flag uncertain, ambiguous, or contradictory information rather than smoothing it over.
7. **Patient confirmation:** Ask the patient to review and confirm important details before finalizing a report.
8. **Doctor review and correction:** Let doctors review, edit, and correct everything in the generated documentation.
9. **Protect sensitive patient data:** Treat all patient audio, transcripts, and health records as sensitive data; enforce authentication, authorization, and secure storage.
10. **Never invent facts:** Never invent symptoms, medicines, allergies, durations, or other facts. If information was not stated by the patient, store and display it as `"not stated"` — never guess.

---

## 2. Engineering Rules

1. **No secrets in frontend or git:** Never place API keys or secrets in frontend code (`frontend/`) or commit them to git.
2. **Backend-only AI calls:** All AI calls (speech-to-text, translation, text-to-speech, structured extraction) must go through the FastAPI backend.
3. **Swappable provider interfaces:** Every AI capability (`stt`, `translate`, `tts`, `llm`) must sit behind a clean provider interface so providers can be swapped without rewriting business logic.
4. **No fake AI presented as real:** Never return hardcoded or mocked AI responses as if they were real AI output.
5. **Explicit unconfigured state:** When AI is not configured (`AI_PROVIDER=none` or missing credentials), the app must show a clearly labelled **"AI not configured"** state.
6. **No dead UI:** Do not leave buttons, links, or screens in the app that do nothing.
7. **No fake patient proof:** Never present fake or synthetic patient data as proof that the AI works.
8. **Modular, typed code:** Write modular code using Python type hints on the backend and TypeScript types on the frontend.
9. **Tests and manual checklists:** Every feature must ship with automated tests and a manual test checklist.
10. **Windows PowerShell commands:** Provide Windows PowerShell commands for any terminal instructions.

---

## 3. Honesty Rules

1. **No unverified language claims:** Never claim support for a language, dialect, or sign language that has not been implemented and tested.
2. **Language status tracking:** Maintain the language status table in [docs/AI_PROVIDERS.md](AI_PROVIDERS.md) with the columns:
   - `language`
   - `speech-to-text`
   - `translation`
   - `text-to-speech`
   - `tested (yes/no)`
