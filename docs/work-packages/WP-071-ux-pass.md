# WP-071: UX pass over the existing pages (ADR-0023)

Status: done

Tier: strong   ·   Depends on: WP-022, WP-069, WP-070   ·   Size: L (two phases)

## Goal
The existing pages follow ADR-0023: tier-1 screens (documenting, adapting forms, setup) speak plain language and hide semantics behind
"Technical details"; every page has a clear title and one main action; texts follow one glossary (de + en). Nothing is removed that
experts need, and no feature is added.

## Read first
`docs/adr/0023-plain-language-first.md`; `docs/adr/0020-import-modes-and-namespaces.md` § Decision (the questions stay, only their wording
and defaults change); `docs/design/README.md`; `frontend/src/i18n/en.json` + `de.json`; `frontend/src/components/profile-editor/technical-details.tsx`
(the pattern to generalise); the components named in the inventory below.

## Inventory (found while preparing; the phase-1 sketches confirm or extend it)
| Area | Tier | Today | Change |
|---|---|---|---|
| Project list | 1 | slug column in mono, origin badge "frozen" | title first, kind as words, "fixed" badge, short name only on hover/secondary |
| Create project dialog | 1 | "Part of the project's URI", own namespace field | hint "part of the web address"; namespace under "Advanced" |
| Project header | 1 | full project URI under the title | title + kind only; URI/namespace move to the overview's technical panel (A3) |
| Project overview | 1 | rows Namespace, URI, Languages first | description and purpose first; technical rows in the shared panel |
| Setup wizard, import dialogs | 1/3 | "(OWL)", "(SHACL)", namespace questions, file formats | plain titles ("data model", "form profile"); ADR-0020 questions with preselected answers, namespace under "Advanced" (A4) |
| Import report | 3 | keys IRI, Scheme URI, Detected namespace, properties outside the ontology | a plain summary line on top ("1024 terms imported, 2 notes"); the key table in the technical panel |
| Pin dialog, pinned profile | 1 | "Pin a profile release" | "Choose the form version"; explains what changes for existing records |
| Create documentation project | 1 | create, then a separate "Pin" step on the empty project | the create dialog offers the form version, the recommended public profile (KuR) preselected; the project is ready to document in one step (human, 2026-11-10) |
| Record list, record editor | 1 | mostly fine; issue texts mention URI / local ID | issue and hint texts per glossary |
| Record form: references, picker | 1 | "URI", "Enter URI", "Concept URI", "Local ID" | "web address", "enter a web address", "own ID (e.g. inventory number)" |
| SHACL report | 1 | title "SHACL report", paths as IRI local names, record ids as 8 hex chars | "Completeness check"; results by field label and record label; technical path in the panel |
| Downloads | 1 | "RDF: Turtle JSON-LD" | one "Download" menu: "as linked data (Turtle / JSON-LD)", "as JSON" |
| Releases tab | 1 | "Releases", "Download (JSON)" | "Versions" (glossary), "Publish version" stays the one main action |
| Concept table, tree, detail | 2 | notation column, URI with copy, property names from the registry | vocabulary words for columns and property labels; URI + notation as secondary line with copy |
| Classes, properties | 3 | technical | one-line explanation of class/property on first view; otherwise unchanged |
| All pages | – | several equal-weight buttons, crowded headers | one primary action per page, others outline/ghost or in a menu; empty states name the next step |

## Tasks
**Phase 1 — proposal (stop for the human):**
1. Write `docs/design/ui-glossary.md` (term → en / de per tier) from ADR-0023 A2.
2. Publish one sketch page (artifact) with before/after per area of the inventory: screenshots of today (from the running app) and a
   low-fidelity mock of the change, each with the affected strings. **Stop** and ask the human to approve or adjust; record the answers here.

**Phase 1 state (2026-11-10):** glossary `docs/design/ui-glossary.md` (proposal); sketch page with areas S1–S13
(https://claude.ai/artifact/Vr99m8e5cf6tg53vzTYyHu, screenshots from the e2e database with the seeds). Found beyond the inventory: "new"
origin badge and slug column on every list/header, the import license warning cites "ADR-0020", the frozen profile overview shows an
instance namespace, the SHACL table shows raw IRIs and 8-character record ids. **Approved (human, 2026-11-10): build the sketches as shown**, with these changes: S2 kinds read "Document" (not "Document objects":
the app is domain-agnostic) and "Define a form" (forms can be built from scratch, not only adapted); project titles are content and are
never renamed or translated (the mock's "data model" titles were wrong; the glossary covers UI words only); the three-file setup wizard
stays in the import menu (WP-029, the one-zip upload, is what was dropped). Dark mode stays manual (`d` key). A welcome area for visitors
and an interactive tutorial go to the backlog.

**Phase 2 — implementation (after approval):**
3. Generalise `TechnicalDetails` into `components/technical-details.tsx` (list of label/value rows, copy buttons for addresses); use it in
   the designer, overview, import report, resource detail, completeness check.
4. Apply the approved changes per area; i18n strings de + en per glossary (keys may stay, texts change; rename keys only where the
   meaning changes).
5. Page headers: shared `PageHeader` (title, optional one-line purpose, one primary action slot) used by the project pages.
6. Tests: tier-1 "no technical text in the default view" tests for project overview (documentation and profile), record editor, pin
   dialog, completeness check, import dialog default path; update existing tests and e2e selectors to the new texts.
7. ADR-0023 consequences: review-checklist item, AGENTS.md line, `docs/STATUS.md`.

## Acceptance criteria
- Phase 1: glossary committed; sketch page approved by the human (answers recorded in this file).
- Every tier-1 screen in the inventory passes its no-technical-text test; tier-2/3 screens show technical values only as secondary text
  or in the technical panel.
- Every page has at most one primary button.
- `make test` and `make e2e` pass; no feature or API change.

## Tests required
See task 6; no backend tests (no backend change).

## Out of scope
Instance theme and branding (WP-028), new features, concept editing (WP-032+), a global expert switch (ADR-0023 A5), backend renames.

## Decisions
**Answered:** B1–B5 as recommended (human, 2026-11-10); ADR-0023 accepted.

- **B1 Two phases with a sketch page before building.** *Recommended* — wording and layout are your call; sketches are cheaper to change.
- **B2 Scope:** all pages of the inventory in this package; ontology pages only get the explanation line. *Recommended.*
  Alternative: tier-1 pages only now, vocabulary pages later (smaller, but the demo also shows the vocabulary browser).
- **B3 Order:** before the MVP demo WP-026 (WP-026 then depends on WP-071, and its demo script uses the new wording). *Recommended.*
- **B5 One-step documentation project:** the create dialog also pins the chosen form version (two existing API calls, no API change;
  the only behaviour change of this package). *Recommended* — it removes the separate pin step for normal users.
- **B4 Screenshots:** phase 1 uses screenshots of the running app (Playwright, e2e database with the seeds). *Recommended.*

## Human steps
Approve ADR-0023 (A1–A5) and B1–B4; in phase 1, approve or adjust the sketches and the glossary words.

## Review
2026-11-10, Claude Opus 5.5 (batch review WP-028, WP-071, WP-026, pre-review fixes; `reviewed..HEAD`, plus `/security-review`).
- Every tier-1 area of task 6 has a no-technical-text test (overview doc + profile, record editor, pin dialog, completeness check, import
  default path, create dialog); one primary button per page via `PageHeader`; `TechnicalDetails` generalised, old copy removed.
- B5 (create + pin in two calls, `use-projects.ts` `useCreateProject`): the pin result is not thrown (the generated client does not throw
  without `throwOnError`, also on network errors), so a failed pin still opens the created project, whose records page asks for the form
  again; no orphaned retry with a taken short name. The user is not told that the form was not chosen. Accepted as designed; a notice
  would be new behaviour (see the report).
- License links: `ExternalLink` keeps the http(s) check; the label is now `licenseName()`.
Verdict: **pass**.
