# WP-228: Every relation to records offers "+ add" and "+ link existing"

Status: ready   <!-- set on the human's instruction 2026-11-30 -->

Tier: strong+review   ·   Depends on: WP-227   ·   Size: M (one commit series)

## Goal
In the record form every relation to records works alike (ADR-0028 § 3, amended 2026-11-26): "+ add" creates a record of the
target page with the link set, "+ link existing" picks one of this project's records, one or several from the field's count.
New is the "link stored there" side (today's linked lists): it shows in the form, not only on the record page, and can link and
unlink existing records, which writes the other record (moved here from WP-181).

## Read first
- `docs/adr/0028-records-are-things-forms-are-views.md` § 3, § 4, § 7; `docs/adr/0024-writes-carry-their-base-version.md`
- `docs/work-packages/WP-227-relations-without-modes.md` § The rule
- `backend/core/services/records.py` (update path, link moves), `backend/core/services/record_links.py` (`linked`)
- `backend/core/api/records.py` (record update), `backend/core/schemas/records.py` (`RecordOut.linked`)
- `frontend/src/components/record-form/record-picker.tsx`, `create-record-dialog.tsx`, `frontend/src/components/records/linked-lists.tsx`
- `frontend/src/lib/linked-lists.ts` (`linkPreset`)

## Seams
- The other record's write: same lock and base version as an edit of it (ADR-0024); a second person editing that record gets 409 —
  `tests_record_links.py`.
- `ResourceLink` rows and the graph cache: a link write refetches records, connections and graphs (`invalidateGraphs`) —
  `record-graph.test.tsx`, `records.test.tsx`.
- Deprecated or other projects' records are never offered (their data is not ours to edit, Q136 c).

## Tasks
1. API (D1): `POST projects/{slug}/records/{id}/links` and `DELETE …/links` with `{key, record, updated_at}`: set or remove this
   record in the back reference of `record` (a record of this project, active, of the field's target page); `updated_at` of
   `record` as base version (409 on change); lock as a record write; permission as editing `record`. A single back reference
   already pointing elsewhere is refused (`record.link_taken`, D2) until WP-181.
2. Record form: a "link stored there" field shows its linked records (from `linked`) with "+ add" (the create dialog with the link
   preset) and "+ link existing" (the picker, D2) and a remove per row; only on a saved record (D3).
3. "Link stored here" fields keep picker and create dialog; the record page's linked lists use the same component.
4. i18n de + en, glossary rows for "link existing" / "remove link".

## Acceptance criteria
- On a saved object, "+ link existing" adds an existing intervention; the intervention's page shows the object.
- Two people: the second link write on the same intervention with an old `updated_at` is 409.
- A viewer gets 403, a stranger on a private project 404.

## Tests required
- Backend: allowed (editor, owner) and denied (viewer 403, contributor per role rules, stranger 404) for both endpoints; wrong page,
  deprecated record, other project's record, `record.link_taken`, 409, `ResourceLink` rows after link and unlink.
- Frontend: form field with linked records, add/link/remove, the hint on a new record.

## Out of scope
Moving a record that belongs to one parent after a question (WP-181); nested display on the record page (WP-238); records of other
projects in linked lists.

## Review focus
The endpoint writes another record: permission on that record's project (always this project), base version, lock, and that only
the back reference key changes (no other data of the target is taken from the request).

## Decisions
- D1 **How "+ link existing" writes the other record.** (a) a small endpoint that sets or removes the back reference on the
  server (one write, locked, checked); (b) the screen loads the other record, edits its data and saves it with the normal record
  save. Recommendation (a): the screen never edits another record's data, and WP-181's question fits there; it adds an endpoint
  (tier `+review`). **Decided 2026-11-30 (human): (a).**
- D2 **A record that already belongs elsewhere** (its back reference allows one and is set): (a) shown in the picker, greyed, with
  "belongs to <name>" until WP-181 adds moving; (b) left out of the picker. Recommendation (a): the person sees why it is not offered. **Decided 2026-11-30 (human): (a), with an explanation on hover (tooltip, also reachable by keyboard), e.g. "Already linked to <name>. An intervention belongs to one object only." No hint at later features in UI text; WP-181 later adds moving after a question.**
- D3 **Before the first save**: links stored in other records need this record's address. (a) the field shows "Save first to link
  records" and the buttons appear after saving; (b) the form saves on the first "+ link existing". Recommendation (a): no hidden save. **Decided 2026-11-30 (human): (a).**

## Human steps
None.

## Result

## Review
