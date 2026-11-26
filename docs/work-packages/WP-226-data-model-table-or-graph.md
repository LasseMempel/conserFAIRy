# WP-226: Data model views: table or graph, one at a time

Status: draft

Tier: cheap   ·   Depends on: –   ·   Size: S (one commit series)

## Goal
The classes and properties pages of a data model show either the table or the graph at full width, chosen with the same view switch
as vocabularies (remembered per project), instead of both side by side (WP-129). The graph gets the room it needs to build a model;
the table gets room for all its columns (human 2026-11-26: the status column was squeezed beside the graph).

## Read first
`frontend/src/components/ontology/ontology-split-view.tsx`; `frontend/src/components/ontology/class-browser.tsx`;
`frontend/src/components/ontology/property-browser.tsx`; `frontend/src/components/resources/view-switch.tsx`;
`frontend/src/lib/view-preference.ts`; `frontend/src/hooks/use-ontology-view.ts`.

## Seams
- One selection (`useOntologyView`) stays shared: a row picked in the table is selected and focused when the graph is shown; a
  class clicked in the graph is the selected row in the table; `class-graph.test.tsx`, `property-browser.test.tsx`.
- `view-preference.ts` gains a view kind; stored choices of the other kinds keep their keys; `view-preference` tests if present.
- The properties page highlights a property's edges in the graph (WP-129 D3); unchanged, shown when the graph is the view.
- The graph stays lazily loaded: only the graph view loads it (bundle check of WP-085 not affected).

## Tasks
1. `view-preference.ts`: kind `model` with views `graph`, `table` (D1: one choice for both pages); `ViewSwitch` accepts it.
2. `ontology-split-view.tsx` → one view at a time (rename to what it is, e.g. `ontology-views.tsx`): the switch above, the chosen
   view at full width; the selected entry survives a switch.
3. Class and property browsers use it; their filters and actions stay above the switch.
4. i18n de + en (reuse `resources.views.*`, add `graph` if missing); `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.
5. vitest: switch shown, default view (D2), remembered per project, selection kept across a switch on both pages.

## Acceptance criteria
- On a data model's classes page only one of table and graph is shown, at full width; the choice is kept after a reload.
- Selecting a class in the table, then switching to the graph, shows that class selected.

## Tests required
As in Task 5.

## Out of scope
Changes to the graph itself or to the table's columns; the vocabulary graph (WP-192).

## Decisions
- D1 **One choice or one per page?** Recommendation: one choice per data model for both pages (classes and properties), so
  moving between them keeps the view.
- D2 **Default view.** Recommendation: the graph (the main view of a data model, roadmap § Data models for everyday users); the
  table one click away.

## Human steps
None.

## Result
