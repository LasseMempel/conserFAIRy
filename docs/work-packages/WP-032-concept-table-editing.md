# WP-032: Concept table: columns, sorting, filters, cell editing

Status: draft

Tier: strong   ·   Depends on: WP-114, WP-117   ·   Size: M (one commit series)

## Goal
The concept table (default vocabulary view, ADR-0012) lets users choose columns from the property registry, sort and filter them,
compare two languages side by side, and (editors) edit a cell in place with the WP-114 inputs. The view is remembered per project in
the browser (Q38 proposal below). Tier changed from cheap to strong (design across files).

## Read first
`docs/adr/0012-concept-property-registry-and-vocabulary-ui.md` § Decision; `frontend/src/components/vocabulary/concept-table.tsx`;
`frontend/src/components/vocabulary/concepts-view.tsx`; `frontend/src/lib/view-preference.ts`; `frontend/src/lib/resource-form.ts`;
`frontend/src/components/resources/edit/field-input.tsx`; `frontend/src/hooks/use-resources.ts` (`useResourcePage`, `useRegistry`,
`useUpdateResource`, `staleResource`); `docs/work-packages/WP-117-resource-list-sort-filter.md` § Tasks.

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
- Cell save vs. detail panel edit of the same concept: both send `updated_at`; 409 → conflict dialog, row refetched; test.
- `view-preference.ts` (table/tree, graph view WP-054) → one versioned object per project; an old stored string still reads; test.
- Registry change (new property) → appears in the column picker without frontend changes (mocked registry entry; test).
- Read-only cases (viewer, frozen, derived columns such as Narrower, Code) → no edit affordance; test.

## Tasks
1. `lib/table-view.ts`: view state (columns, sort, filters, compare language) ↔ WP-117 query parameters and browser storage; unit tests.
2. Column picker (`components/vocabulary/column-picker.tsx`) from `useRegistry(CONCEPT)`, grouped by `group`, with search.
3. Header menus (sort, "show only empty", hide); toolbar filters status, branch (tree search like `ref-input.tsx`), compare language.
4. Cell editing (D3): text in the cell, references with the label search of `ref-input.tsx`, lists in a popover; save sends the whole
   resource with `updated_at`.
5. Split `concept-table.tsx` if it passes ~300 lines (separate commit first); i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Adding the column "Other names" and sorting by it calls the API with `sort=altLabel&lang=…` and shows the result (test).
- "Show only empty" on Definition lists concepts without one (test with mocked API).
- Compare with English shows a second column for every language-text column (test).
- Editor types a definition in the cell → saved, cell shows it; Parent cell finds a term by label (tests); viewer has no edit affordance (tests); stale cell save → conflict dialog (test).
- Reload restores columns, sort and filters (test with storage; works without storage).

## Tests required
vitest + RTL: view state round trip, picker, header menus, filters, compare column, cell edit + 409, read-only.

## Out of scope
API (WP-117); editing several cells at once, copy/paste, CSV export (WP-036); saved views shared between users; the tree view.

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 Accept the proposal above as the answer to Q38 (column picker grouped by registry group with search, header menus for sort and
  "only empty", toolbar filters status/branch/compare language). Decided: yes.
- D2 The view is kept per project in each user's browser storage; no server-side views (human: "No server view!"). Decided: yes.
- D3 Editing directly in the cell, one cell at a time, the whole resource saved with `updated_at`: single-language text typed in the cell
  (Enter saves, Esc cancels); references (Parent) search by label as you type, hits show label + code (nobody types notations); lists
  (Other names) in a small popover; derived columns read-only; only editors write (change suggestions are WP-051). Decided: yes.

## Human steps
None.
