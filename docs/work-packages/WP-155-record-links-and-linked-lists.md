# WP-155: Record links and linked lists

Status: ready

Tier: strong+review   ·   Depends on: WP-148   ·   Size: M (one commit series)

## Goal
Every record write rewrites its `ResourceLink` rows (references to records, foreign addresses and term values); a parent record lists
its linked records through `GraphService`; counts of a linked list are conformance issues of the parent; deleting a record that own
records link to is refused.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3, 5, 7, 8; `docs/adr/0015-graph-queries.md`; `docs/domain-model.md`
§ Resources and links (`ResourceLink`); `backend/core/services/graph.py` (`GraphService.referrers`); `backend/core/services/links.py`
(`LinkBuilder.resolve_uri`); `backend/core/services/records.py` (`RecordService`).

## Seams
- `GraphService.referrers` and `detach_foreign_links`: other projects' rows to a deleted record are detached, never block;
  `tests_records.py`.
- Delete of a record (`RecordService.delete`): own linking records block (409 `record.referenced`, listing them); `tests_records.py`.
- Parent issues: a child create/update/delete recomputes the issues of the parents it links to (old and new) in the same transaction
  under the project lock (D7); `tests_record_locks.py`.
- Re-pin (`revalidate`): link rows rewritten for every record after the type/form change; `tests_records.py`.
- Concept where-used (WP-042 later) reads the term rows; none here.

## Tasks
1. `ResourceLink.inverse` (bool, default false): the row of an inverse step (`^P`); domain model line (D4). Migration.
2. A record link collector walking the class form tree (part-of parts included): `{ref}` → target record, `{uri}` →
   `LinkBuilder.resolve_uri`, concept `{uri}` → `target_uri` (D8); rows rewritten on create, update and re-pin.
3. `GraphService.linked(record, property, inverse)`: records linking to `record` through a `list` field's back reference, ordered by
   creation; `RecordService.describe` adds `linked` (per `list` field key: id, class, label) for one record.
4. Parent counts: a `list` field with `mandatory`/`recommended` and no linked record → a warning on the parent (§ 8).
5. Delete rule and detaching other projects' links; `docs/STATUS.md` (Records line: no longer "no `ResourceLink` rows"), `CHANGELOG.md`.

## Acceptance criteria
- Creating an intervention that `P31_has_modified` → `object/INV-12-3` writes one row (intervention → object); the object's
  `GET` shows it under its linked-list field.
- The object with a mandatory linked list has a warning until the first intervention exists, and again after it is deleted.
- Deleting the object while an intervention links to it → 409 naming it; a link from another project does not block.
- A record holding a term value has a row with that term's URI.

## Tests required
Collector over nested part-of parts and inverse steps; rows after create/update/re-pin; `linked` order; parent warnings on child create,
change of parent and delete; delete rules (own blocks, foreign detached); permission tests for `GET` with `linked` (private: 404).

## Out of scope
Where-used views (WP-042); picker across projects and kept names of foreign targets (WP-139); same-as links (WP-140); bulk table (WP-138).

## Review focus
Link rows only through `GraphService` reads; `linked` shows only records of the same project (no cross-project leak of private
records); the parent-issue recompute takes locks in the order project → records.

## Decisions
Batch Things slice, approved by the human 2026-11-15 ("Set ready"; D1: the split into 134, 148, 155, 135, 156).
- D3 (human 2026-11-15, as recommended): linked lists are the reverse view of the child's back reference.
- D4 (as recommended): `ResourceLink.inverse` (bool) for rows of inverse steps; domain model updated.
- D7 (as recommended): child create/update/delete recomputes the parent's warnings in the same transaction.
- D8 (as recommended): term values get `ResourceLink` rows (`target_uri`).

## Human steps
After the batch: `make db-reset && make demo`.

## Result

## Review
