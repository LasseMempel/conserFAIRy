# WP-128: Ontology graph content

Status: done   <!-- ready set by the human 2026-11-17 ("approved to all", Things 3 prepare) -->

Tier: strong   ·   Depends on: WP-124, WP-127   ·   Size: M (one commit series)

## Goal
In the ontology graph a class node has "+ value", which opens the new-property form of WP-124 with the class preset; deprecated
classes and properties are hidden by default in the graph and the class list, with a switch to show them; properties that apply to
every kind of thing (no "applies to") are listed apart next to the graph; a switch hides the classes of the data models the
ontology builds on (e.g. all CIDOC CRM superclasses in KuR), so the graph shows the own application ontology.

## Read first
`frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/class-graph.tsx`;
`frontend/src/components/ontology/class-node.tsx`; `frontend/src/lib/ontology-graph.ts` (`OntologyGraphBuilder`);
`frontend/src/lib/graph-layout.ts` (`nodeHeight`); `frontend/src/components/resources/resource-detail.tsx` (`onNewProperty`);
`frontend/src/components/resources/resource-tree.tsx`; `docs/open-questions.md` § Q124.

## Seams
- `class-graph.tsx` (257 lines) is split first in its own commit (legend and flow wiring into separate files) before anything is added.
- `lib/ontology-graph.ts` (279 lines) is split before the two options are added (e.g. the filters into `lib/ontology-graph-filter.ts`).
- "+ value" on a node changes its height: `nodeHeight` and `class-node.tsx` change together (STATUS rule); `class-graph.test.tsx`.
- "+ value" goes through the existing `onRelation`/`newProperty` path of `ClassBrowser` with `{domain: [ref]}` and the value type
  preset to text; blocked while the class's edit form is dirty (`blocked`), as connections; `class-graph-connect.test.tsx`.
- The deprecated switch filters the tree passed to `ResourceTree` and the graph builder; selection of a hidden entry is cleared;
  `resource-tree.test.tsx`.
- Properties without domain: read from the property list already loaded by `useClassGraph`; no new request.
- Foreign classes switch: the builder drops foreign nodes reached only through "is a kind of" (and those edges); a foreign class that
  is an end of a relation stays as a muted node, else the relation would vanish; `class-graph.test.tsx`.

## Tasks
1. Split `class-graph.tsx` (no behaviour change).
2. `ClassNode`: "+ value" button (editors only, not on foreign nodes); `nodeHeight` follows.
3. `OntologyGraphBuilder`: option `deprecated: boolean` (default false) drops deprecated classes and their edges; the class list
   filters the same way (`lib/tree` helper, tested); one switch "Show entries no longer in use" above both views, remembered with `useView`.
4. `OntologyGraphBuilder` option `foreign: boolean`; switch "Show classes of the data models this builds on", **off by default**,
   remembered per project with `useView`; shown only when the ontology builds on another one.
5. "For every kind of thing": a short list beside the graph of object and datatype properties without `domain`, each opening its
   detail.
6. i18n de + en (the switch uses the existing glossary word "no longer in use" for deprecated, D4); `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- "+ value" on "Object" opens the new-property form with "applies to: Object" and value type text.
- A deprecated class is not shown until the switch is on, in graph and list alike.
- A property without "applies to" appears under "For every kind of thing" and not as an edge.
- In KuR with the switch off, no CIDOC CRM class is drawn except those that are the value of a KuR relation.

## Tests required
vitest: "+ value" opens the preset form and is hidden for viewers and foreign nodes; deprecated filter in graph and list; the
"every kind of thing" list; foreign switch (kind-of parents hidden, relation ends kept, default off); node height test still passes.

## Out of scope
Layout changes and colours per kind of class (Q124, D1); list/graph side by side and the table view (WP-129, Q123); drawing
superproperties (they stay in the property's detail, `rdfs:subPropertyOf`; D3).

## Decisions
Decided by the human 2026-11-17:
- D1: Q124 (overlaps, colours per kind of class) is not in WP-128; it goes to WP-129.
- D2: The deprecated switch also hides deprecated properties (edges, values on nodes, the property table).
- D3: Superproperties are not drawn in the graph (properties are edges; it would not stay readable); they stay visible and
  editable in the property's detail. A switch hides the classes of built-on data models (off by default).
- D4 (human, 2026-11-17, Things 3 approve): the deprecated switch says "Show entries no longer in use" (glossary word for
  deprecated), not "replaced": ontology entries are often deprecated without `replaced_by`. An entry with `replaced_by` keeps
  its "Replaced by …" link in its detail.

## Human steps
none

## Result
Done 2026-11-17. "+ value" uses the shared `onRelation` path with `{domain}` only (a fresh property without range is text). Both
switches are `useView` kinds (`deprecated`, `foreign`: hide | show). Taken classes are recognised by `isForeign` (absolute id in a
reused project); while hidden, one that ends a relation is a muted foreign node with its own label. A selected class is cleared
when the deprecated switch hides it, not when a link opens a hidden one (its detail still shows). The property count above the
table stays the total, including hidden properties. Unknown start classes now fall back to the roots inside the builder.
