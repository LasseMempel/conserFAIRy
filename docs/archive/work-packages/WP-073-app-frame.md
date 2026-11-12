# WP-073: App frame — host header, credits footer, light/dark switch

Status: done

Tier: cheap   ·   Depends on: WP-028, WP-071   ·   Size: M (one commit series)

## Goal
Every page sits in one frame: a header with the host (tools.LEIZA, left) and the department plus a light/dark switch (right), and a
footer with license, institution, authors and legal links. The app follows the system's light/dark setting until the user picks one.
The "A service of NFDI4Objects" line and the server status dot are gone; the sidebar shows the app name larger, without tagline.

## Read first
`docs/design/README.md` § Logos and layout; `docs/archive/work-packages/WP-028-instance-theme.md` § Layout, § Decisions;
`frontend/src/themes/index.ts`; `frontend/src/components/theme-provider.tsx`, `site-header.tsx`, `app-footer.tsx`, `branding.tsx`,
`app-sidebar.tsx`, `backend-status.tsx`; `frontend/src/layouts/AppLayout.tsx`, `AuthLayout.tsx`.

## Found while preparing
- `getSystemTheme()` in `theme-provider.tsx` always returns `"light"` (the `matchMedia` check is commented out), so "system" never
  turns dark. The provider already supports `light | dark | system` and stores the choice; only the `d` key changes it (a leftover of the
  shadcn Vite template), there is no button.
- The header shows the sidebar toggle, the app name (again: it is also at the top of the sidebar) and `BackendStatus`, a `/api/health`
  dot from WP-003 (first use of the generated client); `useHealth` has no other user.
- The repository has **no `LICENSE` file**; the footer line names a license (H7).
- The LEIZA web logo is the black variant (WP-028 C4); the red original is in `docs/design/source/logos/`.
- Pattern of the other LEIZA tools (tools.LEIZA, e.g. Alligator): dark blue bar, gear symbol + "tools.LEIZA" left, "LEIZA Department of
  Scientific IT" right; footer "MIT License | Leibniz-Zentrum für Archäologie (LEIZA) 2022-2023 | names" and "Impressum | Datenschutz".

## Layout
| Place | Content |
|---|---|
| Header left | shadcn sidebar toggle (unchanged) · gear icon + "tools.LEIZA" (link to the tools portal) |
| Header right | "LEIZA Department of Scientific IT" (link; hidden below `sm`) · light/dark switch at the far right |
| Header colour | the theme's background with a bottom border (H2 a) |
| Sidebar top | app logo (40 px, was 32) + "conserFAIRy" larger and bold, no tagline (H10) |
| Sidebar bottom | user menu only |
| Footer, every page (end of page, not fixed) | publisher logos at 40 px (N4O short claim · LEIZA **red** in light, white variants in dark); line 1: license \| institution year; line 2: authors; line 3: Impressum \| Datenschutz |
| Login page | same header (no sidebar toggle) and footer; app tile stays in the middle |

## Tasks
1. `theme-provider.tsx`: real system detection (`matchMedia`, follows changes while "system" is active); default `system`. Remove the
   `d` key handler and the commented-out code.
2. `components/mode-toggle.tsx`: icon button (sun/moon) with a menu Light / Dark / System (shadcn mode-toggle pattern, existing
   `dropdown-menu`); labels via i18n (de + en); far right in `site-header.tsx`.
3. Theme config (`src/themes/index.ts`): replace `serviceOf` with optional `host` (name, url, department name + url) and `credits`
   (license name + url, holder, years, authors, imprint url, privacy url). Values for this instance per H5, H7–H9; `neutral` has no host
   and shows only the license line and a link to the source repository.
4. `site-header.tsx`: host left, department then switch right; app name and `BackendStatus` removed (delete `backend-status.tsx`,
   `hooks/use-health.ts` + test, the `health.*` i18n keys; the backend `/api/health` endpoint stays for Docker health checks).
   Reused by `AuthLayout` (without the sidebar toggle).
5. `app-footer.tsx`: publisher logos (as today) + three text lines; each segment (`MIT License`, `LEIZA 2026`, each author) never breaks
   inside, so narrow screens wrap only at separators. Footer also in `AuthLayout` (replacing its own `PublisherLogos`).
   Links with `rel="noopener noreferrer"`, external ones open in a new tab.
6. Sidebar brand (`app-sidebar.tsx`): logo 40 px, name `text-lg font-bold`, tagline removed (i18n key `app.tagline` dropped).
7. Remove `ServiceOf` (component, i18n keys `branding.serviceOf`, tests).
8. LEIZA logo: web copy of the red descriptor variant as `src/themes/nfdi4objects/brand/leiza.png` (git-ignored, 112 px high, trimmed);
   update the install note and the C4 line in `docs/design/README.md`.
9. `LICENSE` at the repository root per H7; `license` field in `frontend/package.json` and `backend/pyproject.toml`.
10. `docs/STATUS.md` (dark mode follows the system; frame; health dot gone), `CHANGELOG.md`.

## Acceptance criteria
- With the OS in dark mode and nothing stored, the app opens dark; switching the OS while on "System" switches the app.
- The switch sets Light / Dark / System and the choice survives a reload; pressing `d` does nothing.
- Header and footer as in the layout table on app pages and the login page, in both themes (neutral: no host, license line only).
- No "A service of" text, no tagline, no health indicator anywhere; contrast test still passes.
- No hex values outside `src/themes/`; the frame fits at 360 px width without horizontal scroll.

## Tests required
Theme provider: system dark/light via a mocked `matchMedia`, change event, stored choice wins. Mode toggle: menu sets each value.
Header/footer per theme (`nfdi4objects`: host, department, credits on three lines, legal links; `neutral`: none of them, license line only).

## Out of scope
Own Impressum/Datenschutz pages (Phase 6, legal pages), a welcome area for visitors (backlog), runtime theme switching between
instances, changes to page content.

## Decisions
**Answered (human, 2026-11-10):** all of H1–H11 below.

- **H1 Header layout** as in the table; the status dot is removed, department left of the switch, switch far right, shadcn sidebar
  toggle stays. *Decided.*
- **H2 Header colour:** (a) theme background with a bottom border. *Decided.*
- **H3 Host and credits** live in the instance theme entry (`nfdi4objects`), not in the neutral default. *Decided.*
- **H4 Switch:** one icon button with Light / Dark / System, default System, no keyboard shortcut (single-key shortcuts can fire by
  accident and clash with screen-reader keys, WCAG 2.1.4). *Decided.*
- **H5 Footer text:** "MIT License | Leibniz-Zentrum für Archäologie (LEIZA) 2026" / "Lasse Mempel-Länger, Kristina Fischer" /
  "Impressum | Datenschutz"; no academic titles; same in de and en (names); year extended by hand. *Decided.*
- **H6 Publisher logos stay in the footer**, centred above the text, at 40 px (was 56 px; the short-claim N4O logo stays readable), so the
  footer is about 130 px high. It sits at the end of the page and scrolls with it (not fixed), so it takes no working space. *Decided.*
- **H7 License:** MIT, holder "Leibniz-Zentrum für Archäologie (LEIZA)", for now (revisit if LEIZA or NFDI4Objects set a policy). *Decided.*
- **H8 Legal links:** https://www.leiza.de/impressum and https://www.leiza.de/datenschutz until Phase 6 adds app pages (the ORCID login
  will need its own privacy text then). *Decided.*
- **H9 Host and department links:** both "tools.LEIZA" and "LEIZA Department of Scientific IT" link to
  https://www.leiza.de/forschung/infrastrukturen/digitale-infrastrukturen (the page describes the department and its tools). *Decided.*
- **H10 Sidebar brand:** "conserFAIRy" alone, larger (`text-lg`, bold), logo 40 px, tagline "FAIRification Tool" dropped; a plain
  explanation of the app belongs on the login page / visitor welcome area (backlog). *Decided.*
- **H11** LEIZA logo red in light mode (supersedes WP-028 C4: black); "A service of NFDI4Objects" removed. *Decided.*

**Sketch:** https://claude.ai/artifact/76Bro1mm1gcju3dWgKW4Ym

## Human steps
None (logo files are already installed locally; the red LEIZA web copy is made from `docs/design/source/logos/`).
