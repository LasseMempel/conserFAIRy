# WP-028: Instance theme (neutral default + NFDI4Objects)

Status: draft

Tier: cheap   ·   Depends on: WP-020   ·   Size: M (one commit series)

## Goal
The app ships a neutral default theme (open source) and an instance theme chosen at build time; this instance uses the NFDI4Objects
theme (colors, PT Sans, radius, logo) from `docs/design/README.md`. Primary buttons meet WCAG AA, and light/dark both work.

## Read first
`docs/design/README.md` (tokens, contrast, open point); `frontend/src/index.css`; `frontend/src/components/theme-provider.tsx`;
`frontend/src/components/app-sidebar.tsx` (logo); `frontend/Dockerfile`; `docker-compose.yml` (web build).

## Found while preparing
- `index.css` already hardcodes the NFDI4Objects colors as the **only** `:root` theme (hex values; the generic shadcn tokens are commented
  out, incl. `.dark`). Primary = white on Azurit-Blau (3.7:1, fails AA for button text).
- `theme-provider.tsx` toggles `.dark`, but no dark tokens are active.
- The sidebar logo is `src/assets/FAIRification_Tool.png`; the font is Geist (`@fontsource-variable/geist`).

## Tasks
1. Split tokens: `src/themes/neutral.css` (shadcn neutral light + dark, Geist) and `src/themes/nfdi4objects.css` (tokens from the design README,
   light + dark per C4, PT Sans). `index.css` keeps only the `@theme inline` mapping and base layer; remove the commented-out blocks.
2. Theme selection at build time: `VITE_THEME` (default `neutral`) picks the theme file in `main.tsx` via a static map (no dynamic import
   of arbitrary paths); Docker build arg `THEME` passed through in `frontend/Dockerfile` and `docker-compose.yml`; `.env.example` documents it.
3. Logo per theme (C3): `src/themes/<name>/logo.svg` + wordmark fallback; `app-sidebar.tsx` reads it from the theme map; `app.logoAlt` stays i18n.
4. Primary button per C1; focus ring Azurit-Blau in the N4O theme.
5. Contrast check as a vitest test: for each theme and mode, parse the token file and assert ≥ 4.5:1 for foreground pairs
   (`foreground/background`, `primary-foreground/primary`, `card-foreground/card`, `muted-foreground/background`, `destructive-foreground/destructive`)
   and ≥ 3:1 for `ring/background`.
6. Update `docs/design/README.md` (open point resolved) and `docs/STATUS.md`.

## Acceptance criteria
- `VITE_THEME=neutral` and `VITE_THEME=nfdi4objects` both build; dark mode switches tokens in both.
- Contrast test passes for every theme × mode.
- No hex values outside `src/themes/*.css`; components unchanged except the logo source.

## Tests required
Contrast test (task 5); a sidebar test that the theme logo or the wordmark is rendered.

## Out of scope
Runtime theme switching per user, the sand texture background, text/layout changes (WP-071), backend changes.

## Decisions needed (recommendations first)
- **C1 Primary buttons (N4O):** Dunkelblau background, white text (14.5:1), Azurit-Blau focus ring and links stay Dunkelblau with underline.
  *Recommended* — buttons are small areas; azurite stays the accent. Alternative: white/sand buttons with a Dunkelblau border.
- **C2 Theme choice at build time** (`VITE_THEME`, Docker build arg). *Recommended* — no backend change. Alternative: runtime from a mounted
  `/branding/` folder (needs nginx config, one image for many instances).
- **C3 Logo:** N4O logo SVG committed under `src/themes/nfdi4objects/` if the organisation's license allows it in the public repo; otherwise
  mounted at build from `docs/design/source/` (git-ignored) with the wordmark as fallback. *Recommended: ask the design owner; build until
  then with the wordmark.* What is `FAIRification_Tool.png` — keep it as the neutral logo?
- **C4 Dark mode (N4O):** Dunkelblau is excluded as a large area, so dark mode uses a neutral near-black background with sand text and
  azurite accents. *Recommended.* Alternative: N4O theme is light-only (toggle hidden).
- **C5 New dependency** `@fontsource/pt-sans` (SIL OFL). *Recommended.*

## Human steps
Decide C1–C5; provide the logo SVGs (or confirm the wordmark) and the license for committing them.
