# WP-231: Graph view of a documentation project

Status: ready   <!-- set by the human 2026-11-26 ("yes") -->

Tier: strong   ·   Depends on: WP-042, WP-226   ·   Size: M (one commit series; estimate ~350 production + ~300 test lines)

## Goal
The records page of a documentation project switches between the table and a graph (the same view switch as data models, WP-226).
The graph shows one record and what it is connected to (records, terms, web addresses) from WP-042; clicking a node moves the
focus there, so a term shows which records of this project use it (where-used). The selected node's plain values appear as small
leaves around it (roadmap row 042, human 2026-11-26).

## Read first
`docs/work-packages/WP-042-resource-neighbourhood.md` § Tasks 2–3; `docs/adr/0023-plain-language-first.md` § Decision;
`frontend/src/components/graph/graph-view.tsx`, `graph-canvas.tsx`; `frontend/src/lib/graph-focus.ts`, `graph-layout.ts`;
`frontend/src/components/records/record-list.tsx`; `frontend/src/components/resources/view-switch.tsx` and
`frontend/src/lib/view-preference.ts` (after WP-226); `frontend/src/components/record-form/record-picker.tsx` (record search).

## Seams
- `GraphView` gets its graph from the server per focus (WP-042) instead of the whole graph: a focus change fetches the new
  neighbourhood (TanStack Query, keyed by slug, id, depth); `graph-view.test.tsx` and the class graph tests stay green.
- `view-preference.ts`: kind `records` (`table`, `graph`; D2); other kinds keep their keys.
- Leaves: the selected record's values come from the record read and the pinned form's schema the record page already loads
  (`useRecordSchemas`), terms/classes from the entry read; no second rendering rule for values (reuse the record page's value
  formatting).
- Stale data: the graph is read-only; a save on a record page invalidates the graph queries of its project.
- Lazy loading: the graph code loads only in the graph view (WP-085 bundle check).

## Tasks
1. `hooks/use-neighbourhood.ts` (generated client), `components/records/record-graph.tsx` (node and leaf drawing, outer nodes
   marked "in another project" / "web address", one menu per node: "Open", "Focus here").
2. `RecordList` → view switch "Table | Graph" (D2), remembered per project; the graph starts on D1's record.
3. Search above the graph finds any record of the project (records list `q`), not only the loaded nodes.
4. Leaves of the selected node only (D3), each "field name: value"; addresses and codes only in `TechnicalDetails` (ADR-0023).
5. i18n de + en (glossary words: record, term, web address); no-technical-text test of the graph view.
6. vitest: switch and remembered view, start record, focus moves and refetches, a term shows the records using it, leaves of the
   selected node only, outer nodes open their page (readable) or show the address in the technical details (unreadable/web).
7. `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- On a documentation project's records page, "Graph" shows a record with its linked records and terms; clicking a term shows the
  records of this project that use it.
- The default view shows no web address, code or CRM name.

## Tests required
As in Task 6.

## Out of scope
Editing in the graph (linking by drag as in the class graph); the vocabulary graph (backlog); other projects' records using a term
(the term's own "Connections", WP-140).

## Decisions
- D1 **Where the graph starts.** Options: (a) the record selected in the table, else the most recently changed one: never empty,
  follows the person's work; (b) an empty canvas with a search: one more step every time. Recommendation (a). **Decided 2026-11-26 (human): (a).**
- D2 **Which view first.** Options: (a) the table stays first, the graph is a choice (remembered per project): the list of records is
  what most people come for; (b) the graph first, as decided for data models (WP-226 D2): a documentation project is mostly read
  record by record, so the graph alone shows less. Recommendation (a). **Decided 2026-11-26 (human): (a).**
- D3 **Leaves.** Options: (a) the selected node's plain values as small leaves on the canvas (as the roadmap row says): one look,
  but a record with 30 values crowds the graph, so at most 12 leaves and "+ N more" opens the record; (b) a side panel with the
  values instead of leaves: tidier, but not what the row asked for. Recommendation (a) with the cap of 12. **Decided 2026-11-26 (human): (a), at most 12 leaves.**

## Human steps
None.

## Result
