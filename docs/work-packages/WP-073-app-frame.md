# WP-073: App frame — host header, credits footer, light/dark switch

Status: draft

Tier: cheap   ·   Depends on: WP-028, WP-071   ·   Size: M (one commit series)

## Goal
Every page sits in one frame: a header with the host (tools.LEIZA, left) and the department (right) plus a light/dark switch, and a
footer with license, institution, authors and legal links. The app follows the system's light/dark setting until the user picks one.
The "A service of NFDI4Objects" line is gone.

## Read first
`docs/design/README.md` § Logos and layout; `docs/work-packages/WP-028-instance-theme.md` § Layout, § Decisions;
`frontend/src/themes/index.ts`; `frontend/src/components/theme-provider.tsx`, `site-header.tsx`, `app-footer.tsx`, `branding.tsx`,
`app-sidebar.tsx`; `frontend/src/layouts/AppLayout.tsx`, `AuthLayout.tsx`.

## Found while preparing
- `getSystemTheme()` in `theme-provider.tsx` always returns `"light"` (the `matchMedia` check is commented out), so "system" never
  turns dark. The provider already supports `light | dark | system` and stores the choice; only the `d` key changes it, there is no button.
- The header shows the sidebar toggle, the app name (again: it is also at the top of the sidebar) and the backend status.
- The repository has **no `LICENSE` file**; the footer line "MIT License" needs one (H7).
- The LEIZA web logo is the black variant (WP-028 C4); the red original is in `docs/design/source/logos/`.
- Pattern of the other LEIZA tools (tools.LEIZA, e.g. Alligator): dark blue bar, gear symbol + "tools.LEIZA" left, "LEIZA Department of
  Scientific IT" right; footer "MIT License | Leibniz-Zentrum für Archäologie (LEIZA) 2022-2023 | names" and "Impressum | Datenschutz".
  The NFDI4Objects guide excludes Dunkelblau as a background area (README), so the bar color is a choice (H2).

## Layout
| Place | Content |
|---|---|
| Header left | sidebar toggle · gear icon + "tools.LEIZA" (link to the tools portal) |
| Header right | backend status · light/dark switch · "LEIZA Department of Scientific IT" (link; text only below `sm`, hidden on phones) |
| Sidebar top | app logo + app name + tagline (unchanged; the app name leaves the header) |
| Sidebar bottom | user menu only ("A service of NFDI4Objects" removed) |
| Footer, every page | publisher logos (N4O short claim · LEIZA **red** in light, white variants in dark) · line 1: license \| institution year \| authors · line 2: Impressum \| Datenschutz |
| Login page | same header (no sidebar toggle) and footer; app tile stays in the middle |

## Tasks
1. `theme-provider.tsx`: real system detection (`matchMedia`, follows changes while "system" is active); default `system`; `d` key
   stays as a shortcut. Remove the commented-out code.
2. `components/mode-toggle.tsx`: icon button (sun/moon) with a menu Light / Dark / System (shadcn mode-toggle pattern, existing
   `dropdown-menu`); labels via i18n (de + en); in `site-header.tsx` on the right.
3. Theme config (`src/themes/index.ts`): replace `serviceOf` with optional `host` (name, url, department name + url) and `credits`
   (license name + url, holder, years, authors, imprint url, privacy url). Values for this instance per H3–H8; `neutral` has no host and
   shows only the license line and a link to the source repository.
4. `site-header.tsx`: host left, department + switch right, app name removed; header colour per H2. Reused by `AuthLayout`
   (without the sidebar toggle).
5. `app-footer.tsx`: publisher logos (as today) + credits lines; footer also in `AuthLayout` (replacing its own `PublisherLogos`).
   Links with `rel="noopener noreferrer"`, external ones open in a new tab.
6. Remove `ServiceOf` (component, i18n keys `branding.serviceOf`, tests).
7. LEIZA logo: web copy of the red descriptor variant as `src/themes/nfdi4objects/brand/leiza.png` (git-ignored, 112 px high, trimmed);
   update the install note in `docs/design/README.md` and the C4 line there.
8. `LICENSE` at the repository root per H7; `license` field in `frontend/package.json` and `backend/pyproject.toml`.
9. `docs/STATUS.md` (dark mode now follows the system; frame), `CHANGELOG.md`.

## Acceptance criteria
- With the OS in dark mode and nothing stored, the app opens dark; switching the OS while on "System" switches the app.
- The switch sets Light / Dark / System, the choice survives a reload, `d` still toggles.
- Header and footer as in the layout table on app pages and the login page, in both themes (neutral: no host, license line only).
- No "A service of" text anywhere; contrast test still passes (header colour included if H2 adds a token).
- No hex values outside `src/themes/`; the frame fits at 360 px width without horizontal scroll.

## Tests required
Theme provider: system dark/light via a mocked `matchMedia`, change event, stored choice wins, `d` key. Mode toggle: menu sets each
value. Header/footer per theme (`nfdi4objects`: host, department, credits, legal links; `neutral`: none of them, license line only).

## Out of scope
Own Impressum/Datenschutz pages (Phase 6, legal pages), a welcome area for visitors (backlog), runtime theme switching between
instances, changes to page content.

## Decisions
- **H1 Header layout** as in the table: tools.LEIZA left, department right, switch next to it; the app name stays only in the sidebar.
  *Recommended.*
- **H2 Header colour:** (a) the theme's background with a bottom border (sand in light, near-black in dark — dark mode then looks like
  tools.LEIZA, light mode follows the N4O guide); (b) a LEIZA-Blau `#223466` bar with white text in both modes, like tools.LEIZA (new
  token pair, contrast-tested; a large dark-blue area that the N4O guide excludes for its own Dunkelblau). *Recommended: (a).*
- **H3 Where the host and credits live:** in the instance theme entry (`nfdi4objects`), not in the neutral default. *Recommended.*
- **H4 Switch:** one icon button with Light / Dark / System, default System, `d` shortcut kept. *Recommended.*
- **H5 Footer text:** "MIT License | Leibniz-Zentrum für Archäologie (LEIZA) 2026 | Lasse Mempel-Länger, Kristina Fischer" and
  "Impressum | Datenschutz" (same wording in de and en; these are names). Degrees/titles after the names: *ask.* Year: "2026" now,
  extended by hand (no build-time year). *Recommended.*
- **H6 Publisher logos stay in the footer** above the text (N4O short claim + LEIZA red/white). *Recommended.*
- **H7 License:** add an MIT `LICENSE` (as the other LEIZA tools), holder "Leibniz-Zentrum für Archäologie (LEIZA)". *Ask (institute
  policy).*
- **H8 Legal links:** point to LEIZA's existing Impressum and Datenschutz pages until Phase 6 adds app pages (the ORCID login will need
  its own privacy text then). *Ask for the URLs.*
- **H9 Host and department links:** URL of the tools portal and of the department page. *Ask.*
- **H10 LEIZA logo red in light mode** (supersedes WP-028 C4: black). *Decided by the human, 2026-11-10.*
- **H11 "A service of NFDI4Objects" removed** (sidebar). *Decided by the human, 2026-11-10.*

**Sketch:** https://claude.ai/artifact/76Bro1mm1gcju3dWgKW4Ym (header options (a)/(b) in light and dark).

## Human steps
Answer H2, H5 (titles), H7, H8 (URLs), H9 (URLs); confirm the others.
