# WP-235: Documentation graph: record list by class beside the graph, fewer distractions

Status: draft

Tier: strong   ·   Depends on: WP-234   ·   Size: M (one commit series)

## Goal
Beside the documentation graph a narrow, collapsible list shows every record of the project grouped by class ("Sites (3)",
"Institutions (2)"); a click selects that record in the graph. Per class the person can hide its records from the picture, and
vocabulary terms and outside addresses can be hidden with one switch.

## Read first
- `docs/work-packages/WP-231-documentation-graph.md` § Decisions, § Result
- `docs/work-packages/WP-234-graph-steps-and-whole-project.md` § Tasks, § Decisions
- `frontend/src/components/records/record-graph.tsx` (`RecordGraph`), `frontend/src/components/graph/graph-frame.tsx` (`GraphFrame`)
- `frontend/src/hooks/use-records.ts` (`useRecords`, `useRecordSchemas`)
- `frontend/src/lib/entry-graph.ts` (`toEntryGraph`)
- `docs/design/ui-glossary.md`

## Seams
- Records list API (`GET projects/{slug}/records?type=`): read only, one query per opened class group; no API change.
- Ontology/data model pages: untouched (the sidebar lives in the records graph only, not in the class browser).
- Filters are local state like the focus (WP-231): never stored, not in the URL (D3).

## Tasks
1. `components/records/record-sidebar.tsx`: classes of the pinned form (`useRecordSchemas`), count per class, groups collapsed;
   opening a group lists its records (`useRecords(type)`, paged "show more"); a click calls `go(target)`; the selected record is marked.
2. Per class an eye toggle: hidden classes' nodes and their lines are left out of the drawn graph (filter in `lib/entry-graph.ts`,
   before layout); a switch "Show vocabulary terms and outside links" (default per D2).
3. `RecordGraph` composes sidebar + `GraphFrame` (sidebar collapsible, closed below `md`); i18n de + en; no technical text.

## Acceptance criteria
- Bad Dürkheim: the list shows Sites (3) and Institutions (2); each record can be selected from it.
- Hiding a class removes its nodes and lines; hiding terms removes term and address nodes; the selected record never disappears.

## Tests required
- `components/records/record-sidebar.test.tsx`: groups and counts, selecting focuses, hide class, hide terms, no technical text.
- `record-graph.test.tsx` stays green.

## Out of scope
Server changes; stored filters; a sidebar on data model pages.

## Decisions
- D1 **Where the list sits.** (a) left of the graph, collapsible, only in the graph view; (b) a drop-down "Go to record" above the
  graph: less space, but no overview of what exists. Recommendation (a).
- D2 **Vocabulary terms in the picture.** (a) shown by default, one switch hides them; (b) hidden by default: a cleaner first look,
  but "which records use this term" is not visible until switched on. Recommendation (a) for 1–2 steps; with "All" or whole project
  they could start hidden — (c) hidden by default only in those two. Recommendation (c).
- D3 **Remember filters.** (a) not remembered (like the focus); (b) remembered per project in the browser. Recommendation (a).

## Human steps
None.

## Result
