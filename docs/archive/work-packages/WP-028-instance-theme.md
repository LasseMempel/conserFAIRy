# WP-028: Instance theme and branding (neutral default + NFDI4Objects)

Status: done

Tier: cheap   ·   Depends on: WP-020   ·   Size: M (one commit series)

## Goal
The app ships a neutral default theme (open source) and an instance theme chosen at build time. This instance uses the NFDI4Objects
theme (colors, PT Sans, logos) from `docs/design/README.md`: the app logo identifies the app, NFDI4Objects and LEIZA appear as publishers,
following both style guides. Primary buttons meet WCAG AA; light and dark both work.

## Read first
`docs/design/README.md` (tokens, contrast, § Logos and layout); `frontend/src/index.css`; `frontend/src/components/theme-provider.tsx`;
`frontend/src/components/app-sidebar.tsx`; `frontend/src/layouts/AppLayout.tsx`, `AuthLayout.tsx`; `frontend/Dockerfile`; `docker-compose.yml`.

## Found while preparing
- `index.css` hardcodes the NFDI4Objects colors as the **only** theme (generic shadcn tokens and `.dark` commented out). Primary =
  white on Azurit-Blau (3.7:1, fails AA for button text). `theme-provider.tsx` toggles `.dark`, but no dark tokens are active.
- Logos in `frontend/src/assets/` (PNG only, up to 2614 px, 100–140 KB): app logo `FAIRification_Tool.png` (also a duplicate in `public/`),
  NFDI4Objects digital long/short claim + white variants, LEIZA with descriptor in red/black/white (+ `.jpg`, `.tif`).

## Layout (from both style guides, see design README)
| Place | Content | Rule |
|---|---|---|
| Sidebar top | app logo + app name (links home) | the app's own identity (as today) |
| Sidebar bottom | "A service of NFDI4Objects" + N4O symbol in a white circle | N4O website pattern (symbol in the object circle, p. 27) |
| Footer, every page (thin, sand-dark; never dark blue as area) | N4O logo with short claim (colored; the long claim is unreadable at 56 px) · LEIZA logo with descriptor (black) · legal links slot (Phase 6) | N4O: logo bottom centre with free space (p. 17, 25); LEIZA: descriptor variant, black/red/white only (p. 5–6) |
| Login page | app logo as white tile with caption (N4O service tile, p. 34) + both publisher logos | N4O: logo large and prominent on the front page (p. 25) |
| Header | no logos: page title + one main action (ADR-0023) | |

Clear space: N4O = the height of the "O" of "Objects"; LEIZA = 0.28 × logo width (8 mm at 29 mm, p. 8). Both publisher logos at equal
optical height; white variants only on dark backgrounds (dark mode).

## Tasks
1. Split tokens: `src/themes/neutral.css` (shadcn neutral light + dark, Geist) and `src/themes/nfdi4objects.css` (README tokens, light +
   dark per C4, PT Sans). `index.css` keeps only the `@theme inline` mapping and base layer; remove the commented-out blocks.
2. Theme selection at build time: `VITE_THEME` (default `neutral`) picks a theme entry from a static map in `src/themes/index.ts`
   (tokens, app logo, publisher logos light/dark with alt text and link, service line); Docker build arg `THEME`; `.env.example`.
3. Brand assets: web copies under `src/themes/nfdi4objects/` (downscaled PNG ≤ 2× display size, or SVG if provided); remove the `.tif`,
   `.jpg`, the `public/` duplicate and the unused originals from `src/assets/` (originals go to `docs/design/source/`).
4. Components: `components/app-footer.tsx` (publisher logos + links slot) in `AppLayout`; service line at the sidebar bottom; login page
   per the layout table. The neutral theme has no publishers (footer shows only the links slot). Alt texts via i18n (de + en).
5. Primary button per C1; focus ring Azurit-Blau.
6. Contrast test (vitest): every theme × mode, ≥ 4.5:1 for text pairs (`foreground/background`, `primary-foreground/primary`,
   `card-foreground/card`, `muted-foreground/background`, `destructive-foreground/destructive`), ≥ 3:1 for `ring/background`.
7. `docs/design/README.md` (open point resolved), `docs/STATUS.md`.

## Acceptance criteria
- `VITE_THEME=neutral` and `VITE_THEME=nfdi4objects` both build; dark mode switches tokens and logo variants in both.
- Contrast test passes; no hex values outside `src/themes/`.
- NFDI4Objects build: app logo in the sidebar, service line, footer with both publishers on every page, login page with all three.
- Bundle: brand images together ≤ 300 KB.

## Tests required
Contrast test; footer/sidebar tests per theme (publisher logos with alt text present in `nfdi4objects`, absent in `neutral`).

## Out of scope
Runtime theme switching, the sand texture background, legal pages (Phase 6), text/layout changes beyond branding (WP-071), backend.

## Decisions
**Answered:** C1–C7 as recommended (human, 2026-11-10). C5: logos stay out of the repo until the publishers allow it; the build reads them from a git-ignored folder and falls back to no publisher logos.

- **C1 Primary buttons:** Dunkelblau background, white text (14.5:1), Azurit-Blau focus ring. *Recommended* (small areas, allowed).
- **C2 Theme choice at build time** (`VITE_THEME`). *Recommended.*
- **C3 Logo layout** as in the table above. *Recommended.*
- **C4 LEIZA logo color:** black on sand (calm, does not compete with the azurite accent; LEIZA allows black/red/white). *Recommended.*
  Later option: a LEIZA-Blau (#223466) variant from LEIZA communications, close to N4O Dunkelblau; we do not recolor logos ourselves.
- **C5 Logos in the public repo:** only with the publishers' permission; otherwise they stay in `docs/design/source/` (git-ignored) and the
  build copies them in. *Ask NFDI4Objects and LEIZA communications.*
- **C6 Dark mode (N4O):** neutral near-black background, sand text, azurite accents, white logo variants. *Recommended.*
- **C7 New dependency** `@fontsource/pt-sans` (SIL OFL). *Recommended.*

## Human steps
Decide C1–C7; get permission for the logos (C5) and, if possible, SVG versions.

## Review
2026-11-10, Claude Opus 5.5 (batch review WP-028, WP-071, WP-026, pre-review fixes; `reviewed..HEAD`, plus `/security-review`).
- Scope, tests, size limits, no hex values outside `src/themes/`: ok. New dependency `@fontsource/pt-sans` named (C7).
- Note: task 2 names the Docker build arg `THEME`; it is `VITE_THEME` (same name as the env setting). Docs agree with the code; no change.
- Note: `.env.example` sets `VITE_THEME=nfdi4objects` while the open-source default is `neutral` (compose falls back to `neutral`).
  A fresh clone that copies `.env.example` builds the N4O theme without logos. Left for the human (see the report).
- Security: publisher links and logos are build-time constants with `rel="noopener noreferrer"`; `envDir: ".."` exposes only `VITE_*`.
Verdict: **pass**.
