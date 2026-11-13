# WP-123: Concept table: editing in the cell

Status: ready

Tier: strong   ·   Depends on: WP-032   ·   Size: M (one commit series)

## Goal
Editors change a concept directly in a table cell with the WP-114 inputs: text typed in the cell, the parent found by label, lists in
a small popover. Split from WP-032 (2026-11-13, size).

## Read first
`frontend/src/components/vocabulary/concept-table.tsx` (after WP-032); `frontend/src/lib/table-view.ts` (WP-032, column model);
`frontend/src/lib/resource-form.ts`; `frontend/src/components/resources/edit/field-input.tsx`;
`frontend/src/components/resources/edit/ref-input.tsx`; `frontend/src/hooks/use-resources.ts` (`useUpdateResource`, `staleResource`,
`invalidateResources`); `docs/adr/0024-writes-carry-their-base-version.md` § Decision.

## Seams
- Cell save vs. detail panel edit of the same concept: both send `updated_at`; 409 → conflict dialog, row refetched; test.
- Cell save → `invalidateResources` refreshes the table page, the tree and the open detail panel (prefix key); test.
- Sorted/filtered page: a saved value that moves the row out of the filter keeps the page stable until refetch (no jump while typing); test.
- Read-only cases (viewer, frozen project, read-only copies, derived columns Narrower, Code) → no edit affordance; test.

## Tasks
1. `components/vocabulary/editable-cell.tsx`: per column kind — single-language text in the cell (Enter saves, Esc cancels), reference
   (Parent) with the label search of `ref-input.tsx` (hits show label + code), lists (Other names) in a popover; reuse
   `field-input.tsx`/`resource-form.ts`, no second form logic.
2. Save sends the whole resource with `updated_at` through `useUpdateResource`; 409 uses the existing conflict dialog.
3. Permission gate from the project's role and mode (the same check the detail panel uses).
4. i18n de + en; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- Editor types a definition in the cell → saved, cell shows it (test).
- Parent cell finds a term by label and saves it as reference (test).
- Other names popover adds and removes a name (test).
- Viewer, frozen project and derived columns show no edit affordance (tests).
- Stale cell save → conflict dialog (test).

## Tests required
vitest + RTL: each cell kind, keyboard (Enter/Esc), 409, read-only cases.

## Out of scope
Several cells at once, copy/paste, CSV (WP-036); change suggestions for contributors (WP-051).

## Decisions
Decided (human, 2026-11-13, as WP-032 D3): editing directly in the cell, one cell at a time, the whole resource saved with `updated_at`;
single-language text in the cell; references by label search; lists in a popover; derived columns read-only; only editors write.

## Human steps
None.
