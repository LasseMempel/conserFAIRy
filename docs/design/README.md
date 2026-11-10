# Design sources

Brand material (style guides, logos, background images, font files) is **not** part of the open-source repository: it belongs to the
organisation running an instance. Put it into `docs/design/source/` (git-ignored) and keep only the extracted tokens here.
The instance theme is WP-028 (roadmap, outline); other installations get the neutral default theme.

## NFDI4Objects style guide 2025 (`source/Styleguide_NFDI4Objects_2025.pdf`, 44 pages)

Extracted 2026-11-09 for WP-028.

### Colors
| Role in the guide | Name | Hex | Use |
|---|---|---|---|
| Main background ("Basishintergrund") | Sandton hell | `#EEEAE0` | page background (the guide uses a subtle sand texture image for print/slides) |
| Companion to the light sand | Sandton dunkel | `#CFC5BA` | graphic elements, borders, muted areas |
| Text and logo, main dark tone | Dunkelblau | `#13294B` | text, headings, icons; **not as background or large areas** (guide: "ausgeschlossen") |
| Accent and detail ("Fokuspfeil", signal) | Azurit-Blau | `#0084FF` | highlights, lines, focus, important symbols |
| Spotlight ("Objektkreis") | Weiß | `#FFFFFF` | cards/surfaces that put content in focus |
| Extended earth tones (backgrounds, info graphics) | Sandton 02–06 | `#E7C6AC`, `#D89E76`, `#CD8255`, `#BCA089` | charts, tags, secondary accents |

Contrast (WCAG 2.1, computed): Dunkelblau on white 14.5:1, on Sandton hell 12.1:1, on Sandton dunkel 8.5:1 — fine for all text.
**Azurit-Blau on white is 3.7:1, on Sandton hell 3.0:1:** enough for focus rings, icons and large text (≥ 3:1), **not** for body text,
links or white text on an azurite button (needs 4.5:1). WP-028 has to decide the primary button style (see open point below).

### Typography
- **PT Sans** Regular, Bold only for emphasis (the only fonts embedded in the PDF). PT Sans is free (SIL Open Font License), so the files
  are not needed from the organisation: install `@fontsource/pt-sans` in WP-028 (replaces Geist).
- Scale (print example): H1 46 pt, uppercase; H2 ≈ half of H1 (22 pt), sentence case; body ≈ half of H2 (10 pt). For the app: keep the
  ratios loosely (e.g. H1 uppercase with letter spacing for page titles only), body 14–16 px.
- Text left-aligned, ragged right; centered only as an exception; justified and right-aligned are excluded.

### Shapes and layout
- White circle ("Objektkreis") as a spotlight motif; monolinear icons; "less is more", generous white space; logo with protected space
  (the "O" of "Objects" as the minimum distance).

## Logos and layout (read 2026-11-10 for WP-028)
The app uses the NFDI4Objects style. The LEIZA guide (`source/LEIZA_Styleguide.pdf`, June 2022) is used **only** for placing the LEIZA logo.

**App logo** (`FAIRification_Tool.png`, hexagon): identifies the app; sidebar top. N4O lists it as the service "FAIRifizierungsanwendungen"
in its service grid (N4O p. 34: white tile, logo centred in a frame, caption below).

**NFDI4Objects** (publisher):
- Variants: symbol + long claim, symbol + short claim, symbol only (p. 5). Colored (dark blue/blue) is the main logo; white only for
  cooperation partners or dark backgrounds (p. 6).
- Clear space: the "O" of "Objects" around the logo, never less (p. 4).
- Placement: presentations put the logo bottom centre with generous free space, "present without dominating" (p. 17, 25); the website
  shows the symbol in a white circle top left (p. 27). Dunkelblau is never a background area (p. 15).

**LEIZA** (publisher):
- Use the variant "Logo + Deskriptor LEIZA" (Leibniz-Zentrum für Archäologie) (p. 6).
- Colors: primarily black, red or white; other LEIZA colors (e.g. LEIZA-Blau `#223466`) depending on medium and overall composition (p. 5).
- The red "Markenfläche" (logo bottom left in a colored block) is LEIZA's own layout system; not used here. Its margin (8 mm at 29 mm
  logo width, p. 8) is used as clear space: 0.28 × logo width. LEIZA's typeface (Spezia) is not used.
- No explicit co-branding rule in the guide.

### Files still needed from the organisations (for WP-028)
- PNG logos are in `frontend/src/assets/` (2026-11-10). Still wanted: SVG versions, and permission to commit them to the public repo
  (else they stay here in `source/`).
- Optional: the sand texture `Bg-Sandton-Hell-1920x1080-N4O-*.png` (or SVG) if the app background should use it.

### Decided in WP-028 (2026-11-10)
Primary buttons Dunkelblau with white text (small areas), Azurit focus ring; accent/hover Sandton 02; muted text `#6B6157` (the earlier
`#7A6F63` was 4.1:1 on Sandton hell). Dark mode: near-black, sand text, azurite ring, white logo variants. Tokens: `frontend/src/themes/`.
Footer uses the **short-claim** N4O logo: the long claim is unreadable at footer height (40 px since WP-073).
LEIZA logo: **red** in light mode, white in dark mode (WP-073 H11; replaces the black variant of WP-028 C4).

### Installing the brand logos (per instance, not in the repository)
Originals: `docs/design/source/logos/`. Web copies (112 px high, trimmed) go to `frontend/src/themes/nfdi4objects/brand/`:
`nfdi4objects.png`, `nfdi4objects-white.png`, `leiza.png` (from `Leiza_Logo_Deskriptor_CMYK_rot_LEIZA.png`), `leiza-white.png`
(`.svg` preferred when available). A missing pair hides
that publisher; the build still works.
