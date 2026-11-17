# WP-138: Bulk entry: a linked list as a table

Status: draft

Tier: strong +review   ·   Depends on: WP-156   ·   Size: M (one commit series)

## Goal
A linked list on a record page (e.g. the interventions of an object) can be shown as a table: one row per linked record, one column
per simple field of its class form, terms picked in the cell; a new row is saved as a new record with the link preset, and "copy the
row above" fills a new row from the previous one (ADR-0028 § 3 *linked list*).

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3–4; `backend/core/services/record_links.py` (`RecordLinks.linked`,
`LINKED_MAX`); `backend/core/schemas/records.py` (`LinkedRecord`, `RecordOut.linked`); `frontend/src/components/records/linked-lists.tsx`;
`frontend/src/lib/linked-lists.ts` (`addToListPath`); `frontend/src/components/record-form/schema.ts` (`UiList`);
`frontend/src/hooks/use-records.ts`; `docs/design/ui-glossary.md`.

## Seams
- `RecordOut.linked` gains `data` and `updated_at` per linked record (D1): record page, linked lists, `record-form.test.tsx`
  fixtures; `tests_record_links.py`, `linked-lists.test.tsx`; `make api-check`.
- Each row is a normal record create/update (`create_record`, `update_record`): structure errors per row, warnings stored, the
  parent's linked-list issues refreshed by the server (`RecordLinks.refresh_parents`); the table refetches the parent after a save.
- Optimistic lock: a row sends the `updated_at` it was loaded with; a 409 marks that row and offers the existing merge dialog
  (`merge-dialog.tsx`); other rows are unaffected.
- Record form schema (`record-schemas.json` fixture): columns come from the child class form's UI schema; no generator change.

## Tasks
1. Backend: `LinkedRecord` + `data`, `updated_at` (from the rows `RecordLinks.linked` already loads; still capped by `LINKED_MAX`).
2. `lib/bulk-columns.ts`: from a class form's UI schema the table columns = top-level, non-repeatable fields of kind text, number,
   date, choice, concept; the back reference and nested parts are left out (shown as "open record" link per row). Pure, tested.
3. `LinkedTable` (`components/records/linked-table.tsx` + `use-linked-table.ts`): rows from `record.linked[key]`, cells reuse the
   record-form field inputs (scalar, date, choice, term picker) in a compact variant; a dirty row shows "Save"; a new row is created
   with the back reference preset (same as `linkPreset`); "Copy the row above" copies every column except the identifier field.
4. `LinkedList` gets a list ↔ table switch (remembered per list with `useView`); only editors see editable cells, others a read-only table.
5. Per-row errors: structure errors from the server shown in the row (ADR-0027 codes), conformance warnings as the existing badges.
6. i18n de + en, glossary entry "table"; tier-1 no-technical-text test; `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- An object with three interventions shows them as three rows; editing a cell and saving updates only that record.
- "Copy the row above" then saving creates a fourth intervention linked to the object, with the copied values and a new identifier.
- A row changed elsewhere meanwhile shows the merge dialog; the other rows still save.
- Viewers see the table read-only.

## Tests required
pytest: `linked` items carry `data` and `updated_at`; private project still 404 for non-members (existing permission test extended).
vitest: columns (kinds in/out), new row preset link, copy row above (identifier not copied), per-row 409, read-only for viewers,
no-technical-text.

## Out of scope
Editing repeatable or nested fields in cells; bulk delete; paste from a spreadsheet; tables for *pick existing* relations.

## Review focus
`linked` data only for readable projects (same visibility as the record); no extra query per child (N+1).

## Decisions
- D1: Where the table gets the children's data. **Recommendation: `LinkedRecord` carries `data` and `updated_at`** (one request,
  the rows are already loaded; makes the package `+review` because a response changes). Alternative: one `GET` per child (N
  requests, no API change, tier `strong`).
- D2: Columns. **Recommendation: only top-level single fields** (text, number, date, choice, term); everything else via "open record".
- D3: Saving. **Recommendation: per row** (a "Save" in each dirty row, Enter saves), no "save all" that could half-fail.

## Human steps
none

## Result

## Review
