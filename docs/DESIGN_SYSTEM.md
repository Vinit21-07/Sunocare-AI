# SunoCare AI — Design System

This document defines the visual tokens, typography, components, and accessibility standards for the SunoCare AI frontend.

A live developer gallery is available at `/design-system` when running the frontend dev server.

---

## 1. Colour System

All tokens are defined in [frontend/src/styles/index.css](../frontend/src/styles/index.css) using Tailwind CSS v4 `@theme`.

- **Page surface (`surface-page`):** `#f5f9ff` (soft blue-white)
- **Card surface (`surface-card`):** `#ffffff`
- **Brand (`brand-50` to `brand-900`):** Soft medical blue, with `brand-600` (`#2563eb`) as the primary action colour and `brand-700` (`#1d4ed8`) for hover states.
- **Ink (`ink-50` to `ink-900`):** Neutral slate for headings, body text, and subtle borders (`ink-900` `#0f172a`, `ink-700` `#334155`, `ink-600` `#475569`).
- **Semantic scales:**
  - `success` (green): confirmations and healthy states
  - `warning` (amber): unconfigured AI or needs-review flags
  - `danger` (red): errors and flagged contradictions
  - `info` (sky): informational notices and `AI-generated` badges

### WCAG AA Contrast Pairings Checked

| Foreground | Background | Approximate Ratio | Target |
| --- | --- | --- | --- |
| `ink-900` (`#0f172a`) | `surface-card` (`#ffffff`) | ~17.7 : 1 | Body & headings (AAA) |
| `ink-700` (`#334155`) | `surface-page` (`#f5f9ff`) | ~10.2 : 1 | Secondary copy (AAA) |
| `ink-600` (`#475569`) | `surface-card` (`#ffffff`) | ~7.5 : 1 | Labels & metadata (AAA) |
| `#ffffff` | `brand-600` (`#2563eb`) | ~5.1 : 1 | Primary button text (AA) |
| `#ffffff` | `danger-600` (`#dc2626`) | ~4.8 : 1 | Danger button text (AA) |
| `success-800` (`#166534`) | `success-50` (`#f0fdf4`) | ~6.8 : 1 | Success badges & alerts (AA) |
| `warning-800` (`#92400e`) | `warning-50` (`#fffbeb`) | ~7.1 : 1 | Warning badges & alerts (AA) |
| `danger-800` (`#991b1b`) | `danger-50` (`#fef2f2`) | ~7.9 : 1 | Error states & alerts (AA) |
| `info-800` (`#075985`) | `info-50` (`#f0f9ff`) | ~7.1 : 1 | Info & AI-generated badge (AA) |

---

## 2. Typography

- **Font families (self-hosted via `@fontsource`, no external CDN):**
  - `Plus Jakarta Sans` (weights 600, 700, 800) for display headings and stat numbers (`font-display`)
  - `Inter` (weights 400, 500, 600, 700) for Latin body text
  - `Noto Sans Devanagari` (weights 400, 500, 600, 700) for Marathi and Hindi
- **Type scale & Devanagari-safe line-heights:**
  - `text-display`: `2.25rem` (`36px`) / `1.25`
  - `text-h1`: `1.875rem` (`30px`) / `1.3`
  - `text-h2`: `1.5rem` (`24px`) / `1.35`
  - `text-h3`: `1.25rem` (`20px`) / `1.4`
  - `text-h4`: `1.125rem` (`18px`) / `1.45`
  - `text-body`: `1rem` (`16px`) / `1.6`
  - `text-small`: `0.875rem` (`14px`) / `1.55`
  - `text-caption`: `0.75rem` (`12px`) / `1.5`

---

## 3. Spacing, Radius, Shadows & Motion

- **Radius:** `sm` (`6px`), `md` (`8px`), `lg` (`12px`), `xl` (`16px`), `2xl` (`20px`).
- **Shadows:** Soft layered shadows (`shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`).
- **Motion:** Standard CSS transitions (`150ms–250ms ease-out`); `@media (prefers-reduced-motion: reduce)` disables non-essential animations and transitions.

---

## 4. Components (`frontend/src/components/`)

### UI Primitives (`components/ui/index.ts`)
- **`Button`**: `primary`, `secondary`, `ghost`, `danger`; sizes `sm`, `md` (44px min height), `lg` (48px min height); `loading` spinner; `disabled`; `leftIcon`/`rightIcon`.
- **`Input` / `Textarea` / `Select`**: Labelled form controls with `hint`, `error` (`role="alert"`, `aria-invalid`, `aria-describedby`), and disabled states.
- **`Card` / `CardHeader` / `CardBody` / `CardFooter`**: Structured surface container.
- **`StatCard`**: Metric card with `label`, `value`, optional `trend`, and `icon`.
- **`Badge`**: `neutral`, `info`, `success`, `warning`, `danger`.
- **`Alert`**: `info`, `success`, `warning`, `danger` with optional `onDismiss`.
- **`Modal`**: Focus-trapped dialog (`aria-modal="true"`), closes on `Escape` or backdrop click, locks body scroll, restores trigger focus on close.
- **`ToastProvider` / `useToast`**: Auto-dismissing notifications announced via `aria-live="polite"`.
- **`Spinner` / `Skeleton`**: Accessible loading indicators.
- **`EmptyState` / `ErrorState`**: Standardized zero-data and retryable error states.
- **`Tabs`**: `tablist`/`tab`/`tabpanel` with `ArrowLeft`, `ArrowRight`, `Home`, and `End` keyboard navigation.
- **`Avatar`**: Image with automatic initials fallback.
- **`AIGeneratedBadge`**: Required healthcare safeguard badge reading `"AI-generated"` with a `"Review before relying on this"` tooltip on hover, focus, or click.
- **`LanguageChip`**: Displays native script alongside English (e.g., `मराठी · Marathi`).

### Layout Primitives (`components/layout/index.ts`)
- **`PageContainer`**: Responsive max-width and horizontal/vertical page padding.
- **`Section`**: Section header with optional title, description, and action slot.
- **`Navbar`**: Responsive top bar with `"SunoCare AI"` brand mark, navigation links, actions slot, and working mobile menu toggle.
- **`PublicLayout`**: Shared layout for all public website pages with sticky glass navbar (keyboard-accessible Product/Resources dropdowns, mobile slide-over drawer), inner-page breadcrumbs, scroll-to-top + heading focus on navigation, and multi-column footer.
- **`ResponsiveImageSlot`**: Self-hosted WebP image component with explicit `width`/`height` and automatic gradient placeholder fallback when an image file is not yet present.
- **`AppShell`**: Authenticated workspace shell used by both patient and doctor areas. Provides a fixed left sidebar on desktop (logo, role-driven navigation list with `aria-current="page"`, user card with `Avatar`, name, role, and `Sign out`), a top bar showing the page title, and a focus-managed collapsible mobile drawer (`Escape` closes and returns focus to the toggle button). Includes a skip-to-content link.

> **Charts (Recharts):** Data visualizations use Recharts themed with design tokens (`brand-600` `#2563eb` bars, `ink-500` `#64748b` axis ticks, `ink-200` `#e2e8f0` gridlines, `brand-50` `#eff6ff` hover cursor). Every chart includes an `aria-label` summary region and a visually hidden (`sr-only`) accessible data table, and falls back to `EmptyState` when all values are zero.

---

## 5. Accessibility Rules

1. **Visible focus ring:** All interactive elements show a 2px `brand-600` focus ring (`outline-offset: 2px`) on keyboard focus.
2. **Touch targets:** Primary `md` and `lg` buttons, inputs, selects, tabs, and mobile menu toggles meet a minimum `44px` height.
3. **Screen reader semantics:** Form errors use `aria-invalid` and `aria-describedby`; modals trap focus and use `aria-modal="true"`; toasts use `aria-live="polite"`.
4. **Reduced motion:** Respects `prefers-reduced-motion: reduce`.
