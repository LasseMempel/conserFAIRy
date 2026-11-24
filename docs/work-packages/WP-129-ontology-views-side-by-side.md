# WP-129: Ontology views side by side (list or tree next to the graph)

Status: draft

Tier: strong   ·   Depends on: WP-178, WP-191 (action list)   ·   Size: M (one commit series)

**Split (Prepare 2026-11-22):** the graph look of Q124 (overlaps, colours per kind of class, legend) is not in 129; it is
**WP-193**, so 129 stays M.

## Goal
Classes and properties of an ontology are shown as a flat list or a tree (sub/super) next to the graph, with one selection shared by
both, like the vocabulary views (Q123). The class list is a table (search, sort, "is a kind of" as a column that also names parents in
other data models); the class tree stays for the hierarchy; the property page gets a tree of sub-properties next to its table.
Sub-properties appear in the tree and in the tooltip of a relation edge, never as graph lines.

## Read first
`docs/open-questions.md` § Q123; `frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/property-table.tsx`;
`frontend/src/components/vocabulary/concept-table.tsx` (columns, filters: what can be reused); `frontend/src/components/resources/resource-tree.tsx`;
`frontend/src/lib/view-preference.ts`; `frontend/src/components/ontology/class-graph-flow.ts` (edge labels);
`docs/work-packages/WP-178-graph-focus-and-search.md` § Tasks 2.

## Seams
- Selection: one `?item=` (`useSelectedItem`) drives list/tree highlight, graph selection and focus (WP-178 D3): selecting in the list
  focuses the graph; clicking a node scrolls the list to its row. `class-browser` tests.
- `useView` stored values: `list`/`graph` today become the left panel's `table`/`tree` while the graph is always shown on wide screens
  (D1); old stored values fall back to the default (dev, no migration).
- The vocabulary table (`concept-table.tsx`) is generalised only where it fits (D2): column header, filters, search; its registry
  columns stay vocabulary-only. `concept-table.test.tsx` stays green.
- Property tree: `rdfs:subPropertyOf` inside the project (`useMergedTree` already merges kinds); tree moves for properties are not
  added (D4).
- Narrow screens: list and graph stack; the graph below (`lg:` breakpoint as in `class-graph.tsx`).
- `CheckHint` badges in the table stay until WP-159 removes them (159 depends on this package for the order of edits).

## Tasks
1. Split `class-browser.tsx` first if adding the panel pushes it over the component limit (own commit).
2. `components/ontology/ontology-split-view.tsx`: left panel (table | tree switch), right the graph; one selection; used by the class
   and the property page.
3. Class table (`components/ontology/class-table.tsx`): label, "is a kind of" (labels inside the project, readable names of built-on
   classes, an "outside" badge else; addresses only in `TechnicalDetails`), status; search and sort; reusing the generalised
   table parts of D2.
4. Property tree: sub-properties under their superproperty (`ResourceTree` with the merged property tree); the graph edge tooltip of
   a relation names its sub-properties and its superproperty (plain words; codes only in technical details).
5. Ontology actions first (row 129, older text): in the panel's row menu "add property" and "+ value" first, "new entry below" and
   "is a kind of" in the secondary menu, from `useEntryActions` (WP-191).
6. i18n de + en; tier-1 no-technical-text test for the class table; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.
7. Q123 to `docs/archive/decided-questions.md` with the answer of D1.

## Acceptance criteria
- On the classes page of KuR the table and the graph are visible together; choosing "Objekt" in the table selects and focuses it in
  the graph, and a click on a node selects its table row.
- The table's "is a kind of" column shows "Human-Made Object" (CRM) for Objekt in plain words, no address.
- The property tree shows each KuR relation property (WP-182) under its CRM superproperty's label when that is in the chain, and the
  edge tooltip names it.

## Tests required
vitest: shared selection both ways; table search/sort/"is a kind of" column; property tree with sub-properties; edge tooltip text;
no IRIs/CURIEs/CRM codes on the class table (tier-1 test); narrow-screen stacking smoke test.

## Out of scope
Colours, legend and overlap fixes (WP-193, Q124). Tree moves for properties. Vocabulary graph (WP-192).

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
  inline cell editing (they fit terms, not classes).
- D3 **Properties page shows the class graph** with the selected property's edges highlighted. **Recommendation: yes** (properties
  are edges; there is no separate property graph).
- D4 **Moving properties in the tree** (change the superproperty by drag). **Recommendation: no** (edit form only); tree moves exist
  only for terms and classes.

## Human steps

## Result
