# WP-192: Vocabulary graph

Status: draft

Tier: cheap   ·   Depends on: WP-178, WP-191   ·   Size: S (one commit series; split from roadmap row 178)

## Goal
The terms of a vocabulary can be seen as a graph on the shared graph component: terms as nodes, "broader" as edges (and `related`,
D1), focus, search and the toolbar of WP-178/191, as a third view next to table and tree.

## Read first
`frontend/src/components/vocabulary/concepts-view.tsx`; `frontend/src/components/resources/view-switch.tsx`;
`frontend/src/hooks/use-resources.ts` (`useResourceTree`); `docs/work-packages/WP-178-graph-focus-and-search.md` § Tasks 1–2;
`docs/work-packages/WP-191-graph-toolbar-and-context-menu.md` § Tasks 1.

## Seams
- The tree query is shared with the tree view (`useResourceTree`): no new request; moves in the tree re-render the graph.
- `useView("concepts")` gains the value `graph`; stored views of other values stay valid.
- Large vocabularies (the seeded thesaurus: 1024 terms): the graph starts focused on the selected term, else on the top terms
  (depth 1), never "show all" by default (D2).

## Tasks
1. `lib/vocabulary-graph.ts` (pure, tested): tree → graph model (nodes: terms; edges: broader, D1).
2. `components/vocabulary/concept-graph.tsx` on `components/graph/graph-view.tsx`; actions from `useEntryActions` (new term below,
   move, no longer in use, delete).
3. `ViewSwitch` value `graph` for concepts; i18n de + en; `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- The thesaurus opens in the graph view on its top terms; focusing a term shows its broader and narrower terms.
- The graph component gets no vocabulary-specific code.

## Tests required
vitest: tree → graph (broader edges, cap), start state, view switch remembers `graph`.

## Out of scope
Drag-and-drop moves in the graph (tree moves stay in the tree view). Sunburst (WP-034).

## Decisions
- D1 **Which edges?** **Recommendation: broader only** (the stored hierarchy, ADR-0012); `related` later if wanted.
- D2 **Start state for large vocabularies:** **Recommendation:** focus on the selection, else the top terms at depth 1.
- D3 **Place in the order.** **Recommendation: the queue line "Then …" next to WP-042** (records graph); not needed for the demo.

## Human steps

## Result
