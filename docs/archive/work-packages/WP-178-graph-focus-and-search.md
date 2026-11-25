# WP-178: One graph component with focus and search

Status: done   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: strong   ·   Depends on: WP-128   ·   Size: M (one commit series)

**Split (Prepare 2026-11-22):** roadmap row 178 is larger than M; it is cut by seam: **178** = the shared graph component, focus
and search (ontology graph moves onto it); **WP-191** = toolbar next to the selected node and context menu, actions out of the detail
panel; **WP-192** = the vocabulary graph on the same component. Records (WP-042) reuse it later.

## Goal
One graph component (`components/graph/`) that knows nothing about classes: nodes, edges, a selected node, a focus. The ontology
graph runs on it: focusing a node shows only that node and the nodes connected to it by properties (depth 1, a step to depth 2), a
breadcrumb leads back through earlier focuses, "show all" leaves the focus; a search box jumps to a node (focus and select). A click
on a node still opens its details. "Show more" per node goes (focus replaces it).

## Read first
`frontend/src/components/ontology/class-graph.tsx`; `frontend/src/components/ontology/class-graph-flow.ts`;
`frontend/src/hooks/use-class-graph.ts`; `frontend/src/lib/ontology-graph.ts` (`OntologyGraphBuilder.build`, `neighbours`,
`NODE_CAP`); `frontend/src/lib/graph-layout.ts`; `frontend/src/components/ontology/class-node.tsx` (expand button);
`frontend/src/hooks/use-selected-item.ts`; `docs/archive/work-packages/WP-128-ontology-graph-content.md` § Seams.

## Seams
- `OntologyGraphBuilder.build(focus[])` (expansion list) becomes: the builder makes the whole graph (filters of WP-128 applied);
  the generic `lib/graph-focus.ts` cuts the neighbourhood; `lib/ontology-graph.test.ts` is rewritten for the new split, the filter
  tests stay.
- `nodeHeight` (`lib/graph-layout.ts`) and `class-node.tsx` change together (STATUS rule): the "show more" line goes.
- Connecting by drag (WP-118, `useGraphEdit`) and "+ value" (WP-128) keep working on the new component:
  `class-graph-connect.test.tsx`, `class-graph.test.tsx`.
- Selection stays in the URL (`?item=`, `useSelectedItem`): list and graph share it; focus is local state (D3).
- Layout is computed per shown graph; with focus the shown graph is small, so the dagre run stays cheap.

## Tasks
1. `lib/graph-focus.ts` (pure, tested): `focusOn(graph, id, depth, cap)` → nodes within `depth` steps over relation edges (D1),
   plus the edges among them; `truncated` when `cap` is reached.
2. `components/graph/graph-view.tsx` (+ small parts): React Flow canvas, node types passed in, breadcrumb of focuses, depth switch
   (1 ↔ 2), "show all", search (combobox over node labels; Enter or pick → focus + select; D2). No ontology imports.
3. `ClassGraph` composes it: the builder's full graph, class nodes, connect/"+ value"/edge dialog as today; "show more" removed from
   `ClassNode` and `nodeHeight`.
4. Start state (D3): with a selected class, focus on it; without, "show all" (capped as today).
5. i18n de + en; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- Focus on "Objekt" in KuR shows Objekt and only the classes one relation away; depth 2 adds the next ring; the breadcrumb returns
  to the previous focus; "show all" shows the whole graph.
- Typing "Zustand" in the search and choosing a hit focuses and selects that class; its details open as on a click.
- `graph-view.tsx` and `lib/graph-focus.ts` import nothing from `components/ontology` or `lib/ontology-*`.

## Tests required
vitest: `graph-focus` (depth 1/2, kind-of edges not followed, cap, unknown id); graph view (breadcrumb back, show all, search jumps
and selects); class graph tests updated (connect, "+ value", filters) without "show more".

## Out of scope
Toolbar, context menu and moving actions out of the detail panel (WP-191). Vocabulary graph (WP-192). Records graph (WP-042).
Layout and colours (WP-193, Q124). List/tree beside the graph (WP-129).

## Decisions
- D1 **What counts as "connected by properties"?** **Recommendation: relation edges only** (object properties, both directions);
  "is a kind of" parents are not pulled into the focus, but a kind-of edge between two shown nodes is drawn. Reason: the row says
  "only nodes connected by properties", and in CRM-based models the kind-of ring is the whole CRM. **Decided (human 2026-11-24): as recommended.**
- D2 **Search scope.** **Recommendation: the classes of the shown graph with the WP-128 switches applied** (a hidden built-on class
  is not found until its switch is on); no server search. **Decided (human 2026-11-24: "I like the switches"): search respects the switches.**
- D3 **Start state and persistence.** **Recommendation:** selected class → focus on it; none → "show all"; focus and breadcrumb are
  not stored (a reload starts again from the selection). **Decided (human 2026-11-24): as recommended.**
- D4 **Split** into 178 / 191 / 192 as above; the queue line "Graph overhaul" becomes 178, 191, 193, 129, 159 (dependency order);
  192 goes to the line "Then …" next to a new mention of 042 (not needed for the demo). **Recommendation: yes.** **Decided (human 2026-11-24): yes.**

## Human steps

## Result
Done 2026-11-24. Generic parts: `lib/graph-focus.ts` (`focusOn`, `showAll`), `hooks/use-graph-focus.ts` (trail, depth, shown part),
`components/graph/` (`GraphView` with `FocusBar` and `GraphSearch`, `GraphCanvas` = React Flow with zoom controls and dragged places);
none imports ontology code. `ClassGraph` passes the builder's whole graph, `followsRelation` (D1) and `openable` (search finds own and
built-on classes, not targets outside the project); the canvas part is `ontology/class-canvas.tsx` (dagre once per shown part). The
canvas remounts on every focus or depth change, so it fits the new part and forgets dragged places. A focus hidden by a switch is
skipped (falls back to the previous one or to all). Without the "show more" button the node frame is 18 px and a label line holds
about 21 characters (was 22 / 18). The only way to focus another class in this package is the search (or the breadcrumb); a
"focus here" action belongs to the toolbar of WP-191. Zoom texts moved from `ontology.graph.*` to the shared `graph.*`. Q162: the lazy class graph is awaited once via `src/test/graph.ts` (5 s timeout).
