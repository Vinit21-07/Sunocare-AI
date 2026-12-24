# SunoCare AI — Speech-to-Text (STT) Human Test Log

Real speech recognition quality must be verified by a human speaking real phrases in Marathi, Hindi, and English. Log each test below before marking a language's `tested` column as `yes` in [docs/AI_PROVIDERS.md](AI_PROVIDERS.md).

## How to Run a Test

1. Set `AI_PROVIDER=sarvam` and `SARVAM_API_KEY=<your-key>` in `.env`.
2. Restart the backend container: `docker compose up -d --force-recreate backend`.
3. Sign in as a patient, select your preferred language in `/patient/profile`, and open `/patient/voice-check`.
4. Record a short phrase (up to 28 seconds), click **Transcribe**, and record the result below.

| Date | Language | What was said | What the AI returned | Errors noticed | Tester |
| --- | --- | --- | --- | --- | --- |
| _YYYY-MM-DD_ | _mr-IN / hi-IN / en-IN_ | _exact spoken phrase_ | _AI transcript_ | _none / description_ | _name_ |
