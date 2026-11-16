# WP-155: Record links and linked lists

Status: done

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
Done 2026-11-16. `core/services/record_links.py` (`RecordLinks`: collector, row writes, linked-list issues, parent refresh, `linked`);
`GraphService.linked`/`targets`; `ResourceLink.inverse` (migration 0010); `RecordOut.linked`; delete rule in `RecordService.delete`.
Tests: `tests_record_links.py` (new), `tests_record_locks.py` (child waits for a parent write), `tests_record_classes.py` (fixture moved
to `core/testing/records.py`; the WP-148 test that expected no list warning and the delete of a linked object adjusted).
Judgement calls for the review:
- A `{ref}` to no record of the project rejects the write (422 `record.references`), as for resources; the WP-148 export test that
  linked `object/missing` now links the existing object. On re-pin unresolved refs are left out instead (all records must fit).
- The row property of a reference is the last step of its path; a linked list reads the back step of its *first* step, so lists
  with multi-step paths only match back references whose last step is that step (no such list exists in the seeds).
- `linked` is capped at 500 records per list (`LINKED_MAX`); the parent refresh updates only `issues` (no `updated_at`, no revision
  of its own: the child write bumps it).

## Review
2026-11-16, reviewer: Claude (Opus 5.5), fresh session; diff `reviewed..7f02ac1` (checklist 1–12).
- Review focus: link rows are read only through `GraphService` (`linked`, `targets`, `referrers`); `linked` and `targets` filter
  `project_id=resource.project_id`, so records of other projects never show (test: a foreign link is detached and not listed); the
  parent recompute runs under the project lock, after the child row, and locks parents `select_for_update` ordered by pk — project →
  record → parents, as the docstring says.
- Seams looked at: `GraphService.referrers`/`detach_foreign_links` (foreign rows keep `target_uri`, `{ref}` rows are own-project only),
  `ResourceLink.target` RESTRICT vs. the self-link case (cascade on `source` covers it), `revalidate` (rows rewritten before the list
  issues read them), `RecordService.describe(linked=True)` only on single-record reads.
- Note (no row): `_ui_lists.back` builds the child's key path from local names; it matches the child's record keys as long as
  `ProfileTree` does not disambiguate them (it does only for qualified steps, which a back reference does not have).
- The two-report divergence of a mandatory linked list is covered by the WP-148 finding 1 / Q116.
Verdict: **pass**.
