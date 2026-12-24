# SunoCare AI — Design Review (Step 9.5)

> **Note:** Interactive Chrome remote debugging (`DevToolsActivePort`) was not active during this session, so this audit is based on direct inspection of the implemented JSX/CSS components and layout structure.

## Phase 1 — Before Audit (Critique of Current Screens)

1. **Landing Page (`/`):**
   - *Strengths:* Clear medical blue palette, honest copy, code-drawn two-sided Marathi/English illustration.
   - *Weaknesses:* Flat white cards with minimal depth; hero background is a plain linear fade without a rich mesh/radial atmosphere; no dedicated safeguards trust strip immediately below the hero; "How it works" uses 4 disconnected cards without a visual timeline connector; footer is minimal.
2. **Auth Pages (`/login`, `/register`):**
   - *Strengths:* Clean form validation, clear role cards, and honest prototype disclaimer.
   - *Weaknesses:* Single centered card on a plain background feels like a default template; lacks a split-screen brand panel on desktop with value proposition and healthcare safeguards.
3. **Patient Dashboard (`/patient`):**
   - *Strengths:* Real backend counts, clear safety alert, honest empty state.
   - *Weaknesses:* Plain text greeting without a visual welcome banner; stat cards use static numbers without count-up or display font hierarchy; empty states lack a custom code-drawn SVG illustration.
4. **Doctor Dashboard (`/doctor`):**
   - *Strengths:* Privacy-scoped queue, Recharts 14-day bar chart, accessible hidden table.
   - *Weaknesses:* Lacks a gradient welcome banner; review queue table lacks subtle zebra/hover rows and patient avatar initials; Recharts bars use flat solid fill instead of a brand gradient fill.
5. **Patient Profile (`/patient/profile`):**
   - *Strengths:* Searchable 23-language picker with clear `Planned` vs `In development` states.
   - *Weaknesses:* Language tiles are compact; save button sits at the bottom of a long scroll instead of a sticky save bar.
6. **Microphone Check (`/patient/microphone-test`):**
   - *Strengths:* Clear permission/error guidance, live level meter, and honest privacy notice.
   - *Weaknesses:* Standard rectangular button instead of a prominent, central circular record button with an animated pulse ring while recording.
7. **AppShell & Top Bar:**
   - *Strengths:* Responsive sidebar + mobile drawer with focus management.
   - *Weaknesses:* Top bar shows only the page title (no breadcrumb or today's date in India); active nav item lacks a refined pill/indicator treatment.
8. **Design System Gallery (`/design-system`):**
   - *Strengths:* Documents all tokens and components.
   - *Weaknesses:* Needs to showcase `Plus Jakarta Sans` display/heading typography, updated surface/gradient tokens, and new visual treatments.

## Phase 2 — After Assessment

- **Typography & Colour Depth:** Added self-hosted `@fontsource/plus-jakarta-sans` (`font-display`) for headings and stat numbers, `accent` teal tokens, mesh-gradient page backgrounds (`bg-page-mesh`), translucent glass `Navbar`, shimmer `Skeleton` loaders, and `prefers-reduced-motion` guards.
- **Landing & Auth:** Added safeguards trust strip, timeline connector on "How it works", floating hero illustration, and `AuthSplitLayout` for `/login` and `/register`.
- **AppShell, Dashboards, Profile & Mic Check:** Added workspace breadcrumb + India date in `AppShell`, gradient welcome banners on both dashboards, `Avatar` + zebra/hover rows and gradient-filled Recharts bars on `/doctor`, sticky save bar on `/patient/profile`, and a central circular record button with pulse ring on `/patient/microphone-test`.
