# WP-128: Ontology graph content

Status: draft

Tier: strong   ·   Depends on: WP-124, WP-127   ·   Size: M (one commit series)

## Goal
In the ontology graph a class node has "+ value", which opens the new-property form of WP-124 with the class preset; deprecated
classes and properties are hidden by default in the graph and the class list, with a switch to show them; properties that apply to
every kind of thing (no "applies to") are listed apart next to the graph.

## Read first
`frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/class-graph.tsx`;
`frontend/src/components/ontology/class-node.tsx`; `frontend/src/lib/ontology-graph.ts` (`OntologyGraphBuilder`);
`frontend/src/lib/graph-layout.ts` (`nodeHeight`); `frontend/src/components/resources/resource-detail.tsx` (`onNewProperty`);
`frontend/src/components/resources/resource-tree.tsx`; `docs/open-questions.md` § Q124.

## Seams
- `class-graph.tsx` (257 lines) is split first in its own commit (legend and flow wiring into separate files) before anything is added.
- "+ value" on a node changes its height: `nodeHeight` and `class-node.tsx` change together (STATUS rule); `class-graph.test.tsx`.
- "+ value" goes through the existing `onRelation`/`newProperty` path of `ClassBrowser` with `{domain: [ref]}` and the value type
  preset to text; blocked while the class's edit form is dirty (`blocked`), as connections; `class-graph-connect.test.tsx`.
- The deprecated switch filters the tree passed to `ResourceTree` and the graph builder; selection of a hidden entry is cleared;
  `resource-tree.test.tsx`.
- Properties without domain: read from the property list already loaded by `useClassGraph`; no new request.

## Tasks
1. Split `class-graph.tsx` (no behaviour change).
2. `ClassNode`: "+ value" button (editors only, not on foreign nodes); `nodeHeight` follows.
3. `OntologyGraphBuilder`: option `deprecated: boolean` (default false) drops deprecated classes and their edges; the class list
   filters the same way (`lib/tree` helper, tested); one switch "Show replaced entries" above both views, remembered with `useView`.
4. "For every kind of thing": a short list beside the graph of object and datatype properties without `domain`, each opening its
   detail.
5. i18n de + en; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- "+ value" on "Object" opens the new-property form with "applies to: Object" and value type text.
- A deprecated class is not shown until the switch is on, in graph and list alike.
- A property without "applies to" appears under "For every kind of thing" and not as an edge.

## Tests required
vitest: "+ value" opens the preset form and is hidden for viewers and foreign nodes; deprecated filter in graph and list; the
"every kind of thing" list; node height test still passes.

## Out of scope
Layout changes and colours per kind of class (Q124, D1); list/graph side by side and the table view (WP-129, Q123).

## Decisions
- D1: Q124 (overlaps, colours per kind of class) is linked to WP-128 and WP-129. **Recommendation: not in WP-128**; Q124 stays open
  and goes to WP-129 (which rebuilds the views anyway), so this package changes content only.
- D2: Deprecated properties. **Recommendation: the same switch also hides deprecated properties** (edges, values on nodes, the
  property table).

## Human steps
none

## Result
