# WP-189: Deprecate with a replacement, the same for every kind; slugs fixed at creation

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong+review   ·   Depends on: WP-186   ·   Size: M (one commit series)

## Goal
Records are deprecated like every other resource (released or not, optional "replaced by"); a replacement in the same project inherits
the project's own links for every kind; project slugs are fixed at creation (ADR-0031 § 2, 4–6).

## Read first
`docs/adr/0031-one-life-cycle-for-every-address.md` § 2, 4–6; `backend/core/services/resources.py` (`deprecate`, `delete`);
`backend/core/services/records.py` (delete, locks); `backend/core/services/record_links.py` (`refresh_parents`);
`backend/core/services/projects.py` (`ProjectService.update`); `frontend/src/components/resources/deprecate-resource-dialog.tsx`;
`frontend/src/components/records/replaced-notice.tsx`.

## Seams
- Link inheritance rewrites the data of other resources of the project: their `ResourceLink` rows and, for records, their parents'
  linked-list issues (`RecordLinks.refresh_parents`) → service tests for a concept (narrower move), a class (subclass) and a record
  (linked list follows).
- Locks: project row → old resource → referrers (WP-155 D7 order) → concurrent-edit test (a referrer saved in between).
- Records API refuses the resources API for documentation projects (ADR-0024): records get their own deprecate route calling the same
  service code → permission tests.
- Graph, tree and lists hide deprecated entries by default (WP-128, Q129) → existing tests stay green.
- `PATCH /projects/{slug}` with `slug` → 400 (no UI edits the slug today) → API test.

## Tasks
1. `ResourceService.deprecate(…, replaced_by={"ref": …})`: in the same transaction, rewrite every `{ref}` to the old resource in the
   project's other resources to the replacement (data and `ResourceLink` rows); `{uri}` links of other projects untouched. One code
   path for every kind.
2. Records: `POST …/{slug}/records/{id}/deprecate` (records router, before `records/{path}` like today's `replace`) (editors and owners; body as the resources deprecate) through the same
   service code; parents' linked lists refreshed.
3. Record page: "Deprecate…" in the record menu with the shared `DeprecateResourceDialog` (record picker for "replaced by"); a
   deprecated record shows `replaced-notice.tsx` and is read-only.
4. `ProjectService.update` refuses `slug` (`project.slug_fixed`, message "The short name is fixed when the project is created.");
   `ProjectUpdate` loses `slug`.
5. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- Deprecating object O with replacement O2: O's interventions show under O2; a link from another project still points to O, which
  shows "replaced by O2".
- Deprecating term T with replacement T2 moves T's narrower terms under T2.
- A contributor, viewer, stranger cannot deprecate a record (403/404); an editor can.
- A slug cannot be changed; a project with a wrong slug and no release can be deleted.

## Tests required
As Acceptance; permission tests for the record deprecate route (owner, editor allowed; contributor, viewer, stranger, anonymous
denied); concurrent referrer save; vitest for the dialog on a record.

## Out of scope
Undo (Q44); rewriting other projects' links.

## Review focus
Inheritance writes only resources of the same project and only `{ref}` values that named the old resource; lock order; deprecated
records are read-only on every write path.

## Decisions
- D1 Replacement inherits the project's own links for every kind, narrower terms included (human, 2026-11-19, option a).
- D2 Moved links are rewritten, not kept as deprecated links; releases are the history (human, 2026-11-20).
- D3 Slug fixed at creation (human, 2026-11-20).

## Human steps
None.

## Result
- `core/services/link_inheritance.py` (`LinkInheritance`): checks the replacement (not itself, an active resource of the project) and
  rewrites `{ref}` values of the project's active referrers (found through `GraphService.referrers`, locked in pk order after
  project and old resource); the caller's writer stores data and link rows (`ResourceService._rewrite`: `LinkBuilder`, cycles
  refused; `RecordService._rewriter`: `RecordLinks`). The replacement's own link to the old resource is kept (it would point to
  itself); a list naming both keeps the replacement once.
- `RecordService.deprecate` + `POST …/records/{record_id}/deprecate` (`DeprecateIn`); parents, old record and replacement get
  their linked-list issues refreshed. Record `_locked` already refuses writes to deprecated records (every write path).
- `ProjectService.update` refuses `slug` with 422 `project.slug_fixed` (not 400: `Invalid` is the status of refused input, Q140 a);
  `ProjectUpdate.slug` is `SkipJsonSchema` (gone from the API and client, still read so it is refused, not ignored). The
  `IntegrityError` → `slug_taken` branch of `update` was dead and is removed.
- Frontend: `DeprecateResourceDialog` takes `initial`, a `Deprecate` (`useResourceDeprecation`, `useRecordDeprecation`) and the
  picker as a child; `DeprecateRecordDialog` uses `RecordPicker` (any class) outside a form (`usePickerScope`). `ReplacedNotice`
  shows a `{uri}` replacement through `PickedThing`; without one "This record is no longer in use."
- Tests: `core/tests_link_inheritance.py` (concepts, classes, records incl. another project's `{uri}` link, stale referrer, record
  route permissions, slugs, delete of an unreleased project); `records/deprecate-record.test.tsx`.
- Deleted/rewritten tests: `tests_projects.py` `test_slug_is_immutable_after_release` (replaced by the slug test for every
  project) and `test_slug_taken_concurrently_returns_409` (a slug no longer changes on update); `tests_error_codes_services.py`
  slug cases now expect `project.slug_fixed`; `tests_releases.py` slug assertion 409 → 422; `tests_record_notations.py`
  helper `deprecate` uses the service; `resource-menu.test.tsx` waits for the dialog's button after "Reload" (the conflict
  dialog now closes one tick later).
- Open: Q140 (status 422, active referrers only, replacement must be active).

## Review
2026-11-22, batch reviewer (Claude Opus 5.5), diff `reviewed..e1cb49e` (`docs/review-checklist.md`).
- Checks 1–13 pass. Review focus: `LinkInheritance.inherit` reads referrers through `GraphService.referrers` filtered to
  `project=self.project` and `status=active`, rewrites only values equal to `{"ref": old}`; lock order project → old resource →
  referrers in pk order (both writers lock the project first, so a concurrent referrer save waits; test
  `test_a_referrer_saved_with_the_version_before_the_move_is_stale`). Deprecated records are read-only through `RecordService._locked`
  on update and deprecate; inheritance skips deprecated referrers.
- Record deprecate route: owner/editor allowed, contributor/viewer/stranger/anonymous denied (`test_permissions`, `WRITERS`); the
  resources route stays closed for records.
- Seams looked at: `resources.py::deprecate` / `_rewrite`, `records.py::deprecate` / `_rewriter`, `record_links.py::refresh_parents`,
  `projects.py::update`, `deprecate-resource-dialog.tsx`, `replaced-notice.tsx`, `use-records.ts::useRecordDeprecation` (sends
  `updated_at`; a stale 409 refetches).
- Finding (fixed, 66630d9): the `ProjectUpdate.slug` comment named status 400; the service answers 422 (Q140 a). Comment only, no test.
- Open: Q140 (a)–(c), recommendation confirm (row updated).

Verdict: **pass**.
