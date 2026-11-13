# WP-054: Ontology graph view (read-only)

Status: done

Tier: strong   ·   Depends on: WP-114   ·   Size: M (one commit series)

## Goal
An ontology's classes can be seen as a graph: classes as nodes, "is a kind of" (`subClassOf`) and relations (object properties from
domain to range) as edges, around a chosen class. Selecting a node opens the existing detail panel. Editing in the graph is WP-118.

## Read first
`frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/property-table.tsx` (how all properties load);
`frontend/src/hooks/use-resources.ts` (`useResourceTree`, `useAllResources`); `frontend/src/lib/tree.ts`;
`frontend/src/lib/view-preference.ts`; `docs/adr/0023-plain-language-first.md` § Decision.

## Seams
- Same caches as the class tree and the property table (`useResourceTree` CLASS, `useAllResources` properties) → no new queries; after an
  edit in the detail panel the graph re-renders from the invalidated caches; test.
- `view-preference.ts` is used by the concept view → extend it with a key per view kind, concept view tests stay green.
- Foreign targets (domain/range `{uri}` outside the project): shown as muted nodes with their local name, not selectable; test.
- Large ontologies: the graph never renders more than the neighbourhood cap (D2); test with 500 classes.

## Tasks
1. Dependencies (D1): `@xyflow/react` and `@dagrejs/dagre`; React Flow's stylesheet themed through CSS variables (no hex values).
2. `lib/ontology-graph.ts`: class tree + properties → nodes and edges of the neighbourhood of one class (parents, children, relations
   where it is domain or range, their other ends), "expand" adds a node's neighbourhood; dagre layout; unit tests (pure, no React Flow).
3. `components/ontology/class-graph.tsx`: React Flow canvas, plain labels (ADR-0023), edge labels = property label, legend, zoom
   controls; node click → `select(localId)`; "show more" on a node expands it.
4. Classes tab: view switch "List | Graph" (like the concept view), remembered per project (`view-preference.ts`); the graph starts at the
   selected class, else the roots.
5. i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Choosing a class shows its parents, children and relations; clicking a node opens its details (tests).
- An ontology with 500 classes renders only the neighbourhood (≤ cap) (test).
- No hex color in the new code; the graph is readable in dark mode (theme contrast test still passes).
- `npm run build` stays within the existing bundle warning limits or the size change is named in the Result.

## Tests required
vitest: graph builder (neighbourhood, expand, foreign targets, cap); RTL: view switch remembered, node click selects (React Flow rendered
in jsdom with a mocked `ResizeObserver`).

## Out of scope
Connecting, editing or removing edges (WP-118); storing node positions; properties without a domain (they stay in the property table);
datatype properties as nodes (listed inside the class node instead).

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 New dependencies `@xyflow/react` (React Flow 12, MIT; already named in the roadmap row) and `@dagrejs/dagre` (MIT, automatic layout).
  Node positions are not stored (no entity for them); a user can drag nodes for the session only. Decided: yes.
- D2 The graph shows the neighbourhood of one class (parents, children, relations; expand on demand), capped at 150 nodes, not the whole
  ontology (CRM-sized ontologies are unreadable as one picture). Decided: yes.
- D3 Place: a "List | Graph" switch on the Classes tab, not a new tab. Decided: yes.
- D4 Split from the roadmap row: read-only graph here, drag to connect in WP-118 (one package would exceed M). Decided: yes.

## Human steps
None.

## Result
- New dependencies `@xyflow/react` 12.12, `@dagrejs/dagre` 3.1 (D1). The graph is a lazy chunk (238 kB, gzip 78 kB); the main bundle
  grows by about 2 kB and keeps its existing size warning only.
- Edges of "is a kind of" carry no text label (the legend explains solid vs dashed lines); relation edges show the property label.
- Nodes carry fixed sizes and handle positions (dagre layout), so edges draw before measuring; `renderWithProviders` now also returns
  its `queryClient` (cache-invalidation test).
