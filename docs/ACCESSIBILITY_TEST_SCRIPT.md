# SunoCare AI — Accessibility & Inclusive Testing Script

## 1. Automated Axe Checks
Run inside the frontend container (after `npm install` installs `axe-core`):

```powershell
docker compose exec -T frontend npm test -- src/pages/__tests__/Accessibility.test.tsx
```

And with Chrome DevTools / Playwright axe audit in the browser:
- Verify zero `critical` or `serious` WCAG 2.1 AA violations on `/`, `/home`, `/start`, `/track`, `/doctor/login`, and `/doctor`.

---

## 2. Manual Test Script

### A. Blind / Screen-Reader & Keyboard Users
1. Open `/` with a screen reader (NVDA on Windows or Narrator) and keyboard only (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`).
2. Confirm the **Skip to main content** link is the first focusable element on public and app pages.
3. Confirm every icon-only button announces a meaningful label (`aria-label`).
4. Toggle text size (`A` → `A+` → `A++`) and **Contrast**; reload and confirm preferences persist without horizontal scrolling at `375px` and `1440px`.
5. In `/start`, confirm spoken guidance **does not autoplay** — it starts only when the user clicks the **Spoken guidance** button.
6. Verify focus order stays logical inside modals and the mobile navigation drawer, and `Escape` closes them and restores focus to the trigger button.

### B. Deaf / Hard-of-Hearing Users
1. Confirm **every audio feature has a visible text alternative**:
   - Voice recording shows the transcribed text (or manual typing fallback).
   - Doctor voice replies display accompanying text/instructions.
   - Read-aloud controls fall back to clear text when TTS/device voice is unavailable.
2. Confirm **Sign language** is explicitly labelled **"Coming soon"** and does **not** activate camera capture or show fake recognition output.

### C. Speech-Impaired Users
1. In `/start`, choose **Pictures / Touch** mode (no microphone required).
2. Confirm the patient can select symptoms using pictured chips, mark affected regions on the **body map** (front/back), pick a **pain scale** rating (`0–10`), and answer history/allergy/medicine questions using **Yes / No / Not sure** buttons.
3. Submit the form and verify the summary displays the selected items clearly with an 8-character access code.

### D. Reduced Motion & Light 3D Policy
1. Enable **Reduce motion** in Windows Settings (`Accessibility → Visual effects → Animation effects: Off`) or DevTools (`prefers-reduced-motion: reduce`).
2. Reload `/home` and confirm `OrbVisual` renders the static gradient fallback with **no WebGL canvas**.
3. Open `/start` and confirm **no 3D WebGL canvas** is loaded inside the intake workflow (public pages only).
