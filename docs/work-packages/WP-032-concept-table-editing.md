# WP-032: Concept table: columns, sorting, filters, view kept

Status: ready

Tier: strong   ·   Depends on: WP-114, WP-117   ·   Size: M (one commit series)

## Goal
The concept table (default vocabulary view, ADR-0012) lets users choose columns from the property registry, sort and filter them,
compare two languages side by side. The view is remembered per project in the browser (Q38 proposal below). Editing in the cell is
WP-123 (split 2026-11-13: the whole package was above size M). Tier changed from cheap to strong (design across files).

## Read first
`docs/adr/0012-concept-property-registry-and-vocabulary-ui.md` § Decision; `frontend/src/components/vocabulary/concept-table.tsx`;
`frontend/src/components/vocabulary/concepts-view.tsx`; `frontend/src/lib/view-preference.ts` (storage pattern only);
`frontend/src/components/resources/edit/ref-input.tsx` (label search for the branch filter); `frontend/src/hooks/use-resources.ts`
(`useResourcePage`, `useRegistry`); `docs/work-packages/WP-117-resource-list-sort-filter.md` § Tasks.

## Proposal (Q38)
```
[Search terms…]  Status: [All ▾]  Branch: [Any ▾]  Compare with: [— ▾]        [Columns ▾]
┌──────────────────────┬────────────────┬─────────────────────────────┬──────────┐
│ Term ▾        (de)   │ Parent ▾       │ Definition ▾ (de) │ (en)    │ Status   │
├──────────────────────┼────────────────┼─────────────────────────────┼──────────┤
│ Holz                 │ Material       │ Faserstoff aus … │ Fibrous… │ in use   │
│  K7Q2PX              │                │  (click a cell to type)     │          │
└──────────────────────┴────────────────┴─────────────────────────────┴──────────┘
Header menu ▾: Sort A–Z · Sort Z–A · Show only empty · Hide column
Columns ▾: search + checkboxes grouped by the registry group (Terms, Notes, Matches, …); plain labels (WP-114 D1)
```

## Seams
- `useResourcePage` query key gains sort/filter parameters → the WP-114/115 invalidations still hit the table (prefix key); test.
- `view-preference.ts` (table/tree, list/graph, WP-054) stays unchanged: the table view gets its own versioned key
  (`conserfairy:table:<slug>`) in `lib/table-view.ts`; an unknown or older stored shape falls back to the default view; test.
- Registry change (new property) → appears in the column picker without frontend changes (mocked registry entry; test).
- Derived columns (Narrower, Code) offer no sort/"only empty" the API does not support (WP-117 refuses them with 422); test.

## Tasks
1. `lib/table-view.ts`: view state (columns, sort, filters, compare language) ↔ WP-117 query parameters and browser storage; unit tests.
2. Column picker (`components/vocabulary/column-picker.tsx`) from `useRegistry(CONCEPT)`, grouped by `group`, with search.
3. Header menus (sort, "show only empty", hide); toolbar filters status, branch (label search like `ref-input.tsx`), compare language.
4. Split `concept-table.tsx` if it passes ~300 lines (separate commit first); i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Adding the column "Other names" and sorting by it calls the API with `sort=altLabel&lang=…` and shows the result (test).
- "Show only empty" on Definition lists concepts without one (test with mocked API).
- Compare with English shows a second column for every language-text column (test).
- Branch filter "Material" calls the API with `under=<code>` (test).
- Reload restores columns, sort and filters (test with storage; works without storage).

## Tests required
vitest + RTL: view state round trip (incl. no storage, old shape), picker, header menus, filters, compare column.

## Out of scope
API (WP-117); cell editing (WP-123); editing several cells at once, copy/paste, CSV export (WP-036); saved views shared between users; the tree view.

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 Accept the proposal above as the answer to Q38 (column picker grouped by registry group with search, header menus for sort and
  "only empty", toolbar filters status/branch/compare language). Decided: yes.
- D2 The view is kept per project in each user's browser storage; no server-side views (human: "No server view!"). Decided: yes.
- D3 Cell editing: moved to WP-123 with its decision (split approved by the human, 2026-11-13).

## Human steps
None.
