# WP-150: Inverse pairs follow each other

Status: done

Tier: strong+review   ·   Depends on: WP-133, WP-146   ·   Size: M (one commit series)

## Goal
The two properties of an inverse pair stay consistent: a change of "applies to"/"value" on one swaps into the other in the same
request, and a relation that becomes a value leaves the pair. The class graph and the edit form warn before a change reaches the
reverse property. Answers Q111 and Q112 (human, 2026-11-15: "changing inverse relations should affect the inverted partner",
"warning when removing if reverse exists", "remove insane data on now value holding relations").

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 6; `docs/adr/0024-writes-carry-their-base-version.md` (dependent writes);
`backend/core/services/resources.py` (`update`, `_new_type`, `_write_links`); `backend/core/services/graph.py` (`inverse_of`);
`frontend/src/lib/ontology-graph.ts` (`inversePairs`); `frontend/src/components/ontology/graph-dialogs.tsx` (`EdgeDialog`);
`frontend/src/components/resources/edit/shaped-forms.tsx` (`PropertyForm`); `frontend/src/components/ontology/value-type-choice.tsx`.

## Seams
- Partner rows: locked (`select_for_update`) after the project row, so two editors of P and its partner Q wait instead of deadlocking;
  the partner's `updated_at` moves, so an open form of Q answers 409 `resource.stale` as for any other change (test).
- Partner links (`ResourceLink`): rebuilt from the partner's new data (`_write_links`); `GraphService.inverse_of` reads them (test).
- Partner outside the project (`{uri}`, e.g. a CRM property) or a reused element (`_foreign`): never written (test).
- Frontend cache: `invalidateResources` refetches every `getResource`/`listResources` of the project except the saved one, so the
  partner's detail, the property table and the graph refresh (no change).
- Import (`bulk_create`): not affected; files keep what they state (CRM pairs are not touched).

## Tasks
1. Split first (separate commit): `ResourceService._batch_cycles` → `core/services/hierarchy_cycles.py` (`HierarchyCycles`), so
   `resources.py` stays under 300 lines.
2. `GraphService.inverse_partners(resource)`: resources of the same project that `resource` names as `inverseOf` or that name it.
3. `core/services/inverses.py` `InversePairs(service)`, called by `ResourceService.update` after validation:
   - object property whose `domain` or `range` changed: each partner (same project, not foreign, an object property) gets
     `domain` = new `range`, `range` = new `domain` (an empty list leaves the key out), links rebuilt, `updated_at` bumped;
   - relation → value (WP-146): the own `inverseOf` is dropped, and partners lose their `inverseOf` pointing here.
4. Validation of a value (`owl:DatatypeProperty`) in `ResourceService.validate`-path for create and update: `inverseOf` refused
   (`resource.value_inverse`), a `range` entry `{ref}` (a class of this data model) refused (`resource.value_class_range`).
   Imports are not checked (files keep what they state).
5. Frontend: graph edge of a pair carries the reverse label; `EdgeDialog` confirmation adds "The reverse name “…” changes too.";
   the property edit form shows the same note under "Reverse name" when a reverse exists; choosing a value type in
   "What is entered here?" for a property with a reverse shows "“…” is no longer its reverse name."; "Reverse name" is not offered
   for values. i18n de + en (codes and notes).
6. `docs/STATUS.md`, `CHANGELOG.md`; Q111, Q112 to `docs/archive/decided-questions.md`.

## Acceptance criteria
- Removing class A from "applies to" of P (domain `[A, B]`, range `[X]`) whose reverse Q has domain `[X]`, range `[A, B]`
  leaves Q with range `[B]` (service + API test).
- Switching P to a value drops P's `inverseOf` and Q's `inverseOf → P` in the same request (test).
- `POST`/`PUT` of a value with `inverseOf` or a `{ref}` range answers 422 with the codes (test); allowed/denied permission matrix of
  the update endpoint unchanged (existing test).
- A partner in a frozen or other project is not written (test).
- The edge dialog of a pair edge names the reverse property in its confirmation; the value-type warning appears (RTL).

## Tests required
pytest: `tests_inverses.py` (follow, leave the pair, partner elsewhere, stale partner form), `tests_resources_service.py` (value
checks). vitest: `ontology-graph.test.ts` (reverse label on the edge), `class-graph-connect.test.tsx` or a dialog test (warning),
`reverse-name.test.tsx` (note, value warning).

## Out of scope
Pairing two existing properties automatically when one names the other later (only lists follow); export of inverses (WP-143).

## Review focus
Lock order project → property → partners; no write to a partner outside the project; the drop on relation → value happens only
together with the type change.

## Decisions
- D1, decided (human, 2026-11-15): partners follow (Q112), with a warning in graph and form.
- D2, decided (human, 2026-11-15): a relation that becomes a value leaves the pair; relation-only data is removed, not kept (Q111).

## Human steps
None.

## Result
Done 2026-11-15. Rules in `core/services/properties.py` (`PropertyRules.clean`, `.follow`) instead of `inverses.py`; partners from
`GraphService.inverse_partners`. `ResourceService.update` now locks the project row before the resource row (every update; it bumped
that row at the end anyway). Value errors answer 422 (`Invalid`, as all validation), not 400. Tests: `tests_inverses.py`
(`TestPairsFollow`, `TestValues`), `reverse-name.test.tsx`, `graph-dialogs.test.tsx` (new), `ontology-graph.test.ts`.

## Review
2026-11-15, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`. Seams looked at: `ResourceService.update/deprecate/delete/_locked/
_bump_revision`, callers of `ResourceService.update` (`core/api/resources.py`, nothing else), `GraphService.inverse_of` (readers of the
rebuilt links), `ReverseNameInput`, `ValueTypeChoice`, `EdgeDialog`, `OntologyGraphBuilder`.
1. **Lock order (fixed).** `update` now locks project → resource → partners, but `deprecate` and `delete` still locked the resource first
   and the project last (`_bump_revision`): deprecating Q while someone saves its partner P deadlocks (P's update holds the project and
   waits for Q; the deprecate holds Q and waits for the project). Fix: `ResourceService._lock_project()` first in `update`, `deprecate`,
   `delete` (`core/services/resources.py`); test `tests_inverses.py::TestPairsFollow::test_every_write_locks_the_project_row_first`
   (deprecate and delete fail on the old code).
2. **Acceptance "service + API test" (fixed).** The follow had only service tests; added
   `tests_inverses.py::TestPairsFollow::test_the_api_swaps_the_change_into_the_reverse`.
3. **Form note promised too much (fixed).** "Changes … also change the reverse property" showed for any picked reverse name, also for a
   property outside the project (e.g. a CRM property `{uri}`), which is never written. Now only for a property of this project
   (`reverse-name-input.tsx`); test `reverse-name.test.tsx` "does not promise a follow for a reverse outside this project" (fails on the
   old code).
4. **Left open → Q113:** pairing in the same save as a list change overwrites the new partner's lists (they follow only when lists
   change, so the outcome depends on what else was edited); the edge dialog's "changes too" also shows for a reused (read-only) reverse.
Checks 4–9: no new endpoint; values refused with 422 via `Invalid` (ADR-0027 codes); no raw SQL; i18n de + en; no URIs on the forms.
Check 12: `ProfileTree`, schema builder, validators and writers not touched.
Verdict: **pass** (after fixes 1–3).
