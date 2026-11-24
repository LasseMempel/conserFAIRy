# WP-129: Ontology views side by side (table next to the graph)

Status: ready   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: strong   ·   Depends on: WP-178, WP-191 (action list), WP-208   ·   Size: M (one commit series)

**Split (Prepare 2026-11-22):** the graph look of Q124 (overlaps, colours per kind of class, legend) is not in 129; it is
**WP-193**, so 129 stays M.

## Goal
Classes and properties of an ontology are shown as a table next to the graph, with one selection shared by both (Q123, D1 as
decided 2026-11-24: table only, no ontology tree). The class table has search, sort and "is a kind of" as a column naming every parent,
own and foreign; the property table gets "based on" the same way. A class's detail panel lists its inherited properties (read-only).
Sub-properties appear in the "based on" column and in the tooltip of a relation edge, never as graph lines.

## Read first
`docs/open-questions.md` § Q123; `frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/property-table.tsx`;
`frontend/src/components/vocabulary/concept-table.tsx` (columns, filters: what can be reused); `frontend/src/components/resources/resource-tree.tsx`;
`frontend/src/lib/view-preference.ts`; `frontend/src/components/ontology/class-graph-flow.ts` (edge labels);
`docs/work-packages/WP-178-graph-focus-and-search.md` § Tasks 2.

## Seams
- Selection: one `?item=` (`useSelectedItem`) drives the table highlight, graph selection and focus (WP-178 D3): selecting in the list
  focuses the graph; clicking a node scrolls the list to its row. `class-browser` tests.
- `useView("classes")` (`list`/`graph`) goes: table and graph are always shown together on wide screens (D1); old stored values are
  ignored (dev, no migration). The class tree and its drag moves (`useTreeMove` for classes) leave the ontology views; `ResourceTree`,
  `useTreeMove` and `lib/move.ts` stay for vocabularies (the `owl:Class` entry of `MOVABLE` and class-only move code go: no dead code) (`resource-tree.test.tsx`, vocabulary move tests stay green).
- The vocabulary table (`concept-table.tsx`) is generalised only where it fits (D2): column header, filters, search; its registry
  columns stay vocabulary-only. `concept-table.test.tsx` stays green.
- Inherited properties in the detail panel: the same candidates query the form designer reads (`PropertyCandidates.for_class`,
  `inherited`), no new request kind; `resource-detail.test.tsx`.
- Narrow screens: list and graph stack; the graph below (`lg:` breakpoint as in `class-graph.tsx`).
- No hint badges: WP-208 (before this package) removes the CRM checks; the table has no check column.

## Tasks
1. Split `class-browser.tsx` first if adding the panel pushes it over the component limit (own commit).
2. `components/ontology/ontology-split-view.tsx`: left the table, right the graph; one selection; used by the class and the property
   page; the class tree and the `list`/`graph` view switch are removed from `class-browser.tsx`.
3. Class table (`components/ontology/class-table.tsx`): label, "is a kind of" (labels inside the project, readable names of built-on
   classes, an "outside" badge else; addresses only in `TechnicalDetails`), status; search and sort; reusing the generalised
   table parts of D2.
4. Property table: a "based on" column (superproperties, own and foreign, plain words); the graph edge tooltip of a relation names its
   sub-properties and its superproperty (plain words; codes only in technical details). Class detail panel: a read-only
   "Inherited properties" section (label, the model it comes from).
5. Ontology actions first (row 129, older text): in the panel's row menu "add property" and "+ value" first, "new entry below" and
   "is a kind of" in the secondary menu, from `useEntryActions` (WP-191).
6. i18n de + en; tier-1 no-technical-text test for the class table; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- On the classes page of KuR the table and the graph are visible together; choosing "Objekt" in the table selects and focuses it in
  the graph, and a click on a node selects its table row.
- The table's "is a kind of" column shows "Human-Made Object" (CRM) for Objekt in plain words, no address.
- The property table's "based on" column shows each KuR relation property's (WP-182) CRM superproperty by label, and the edge tooltip
  names it.
- The detail panel of "Objekt" lists the CRM properties it inherits, read-only.
- The ontology views show no class tree and offer no drag moves; the vocabulary tree still moves terms.

## Tests required
vitest: shared selection both ways; table search/sort/"is a kind of" column; property "based on" column; inherited properties
section; edge tooltip text;
no IRIs/CURIEs/CRM codes on the class table (tier-1 test); narrow-screen stacking smoke test.

## Out of scope
Colours, legend and overlap fixes (WP-193, Q124). Any ontology tree. Vocabulary graph (WP-192).

## Decisions
- D1 **Q123 answer: which list views?** **Recommendation:** classes: table (default) and tree as the left panel's two views, the
  graph always beside them (stacked on narrow screens); properties: table (default) and sub-property tree, the same graph beside.
  A class appears at the top of the tree only when it has no parent inside the project (Q123 recommendation).
  **Decided (human 2026-11-24): a table only**, for classes and properties, with the graph beside it; "is a kind of" (classes) and
  "based on" (properties) columns name every parent, own and foreign, in plain words, sortable and filterable. No class or property
  tree in the ontology views (the tree stays for vocabularies); dragging classes onto new parents goes, parents change in the edit
  form. D4 is moot. Also decided: the class detail panel gets a read-only "Inherited properties" section, from the list the form
  designer already loads (no backend change).
- D2 **Reuse of vocabulary parts.** **Recommendation:** reuse column header, search and filter parts by extracting them from
  `components/vocabulary/` into `components/resources/table/` (extend, don't copy); do not reuse the registry-driven column set or
  inline cell editing (they fit terms, not classes). **Decided (human 2026-11-24): as recommended.**
- D3 **Properties page shows the class graph** with the selected property's edges highlighted. **Recommendation: yes** (properties
  are edges; there is no separate property graph). **Decided (human 2026-11-24): as recommended.**
- D4 **Moving properties in the tree** (change the superproperty by drag). **Recommendation: no** (edit form only); tree moves exist
  only for terms and classes.

## Human steps

## Result
