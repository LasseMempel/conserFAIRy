# WP-146: Changing a property between value and relation (API)

Status: done

Tier: strong+review   ·   Depends on: WP-132   ·   Size: S (one commit series)

## Goal
`PUT …/resources/item` accepts an optional `type`, so a property that is in no release can switch between `owl:DatatypeProperty` and
`owl:ObjectProperty` together with its new range (WP-124 D4). A released property, and every other type change, is refused with a code.
Split from WP-124 (D5) so that the UI package touches no endpoint.

## Read first
`docs/work-packages/WP-124-value-types-in-plain-words.md` § Decisions D4; `backend/core/api/resources.py` (`update_resource`);
`backend/core/schemas/resources.py` (or wherever `ResourceUpdate` lives); `backend/core/services/resources.py` (`ResourceService.update`,
`_locked`, `_write_links`); `backend/core/services/releases.py` (`ReleaseService.latest_local_ids`); `docs/adr/0027-error-codes.md`.

## Seams
- `ResourceLink` rows are rebuilt from the validated data as on every update (`_write_links`); a relation turned into a value drops
  its class links (test).
- Optimistic lock (`updated_at`, ADR-0024): the type change takes the same `_locked` path; a stale base answers 409 as today (test).
- Class graph cache (frontend `use-resources` lists by type): the WP-124 form invalidates both property lists; none here (no UI).
- Profiles built on an earlier release are unaffected: only unreleased properties may change (D1); `PropertyCandidates` reads releases.
- Records: none (ontology projects only; `ResourceService` refuses documentation projects already).

## Tasks
1. `ResourceUpdate`: optional `type` (one of the registered types, validated as today on create).
2. `ResourceService.update(…, type=None)`: when `type` differs from `resource.type`: allowed only between `owl:DatatypeProperty` and
   `owl:ObjectProperty`, only when the local id is in no release of the project (any version, D1), only in a writable project
   (as today); otherwise `Conflict` with `resource.type_fixed` (other types) or `resource.type_released` (released). The data is
   validated against the new type.
3. API: pass `type` through; `make api` (generated client, `openapi/app.json`).
4. i18n de + en for the two codes (`lib/api-errors.ts` mapping pattern); `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- An unreleased datatype property with range `xsd:string` becomes an object property with range `[{ref: Factory}]` (test).
- The same after a release of the project answers 409 `resource.type_released` (test).
- `owl:Class` → `owl:ObjectProperty` answers 409 `resource.type_fixed` (test).
- Editor allowed; viewer 403, anonymous 401/403, non-member of a private project 404 (permission tests).
- `make api-check` passes.

## Tests required
pytest: `tests_resources.py` (or the module of `ResourceService.update` tests) for the four cases above and the stale base;
`tests_api_resources.py` permission test allowed/denied for the `type` change.

## Out of scope
Any UI (WP-124); "replace by a new property" (existing deprecate + `replaced_by` path, used by WP-124).

## Review focus
`core/api/`: the new field cannot change the type of a class, a concept or a record; the release check covers every release of the
project, not only the latest; no write happens before the checks.

## Decisions
- D1: "in no release" means in no release of any version (a property released in 1.0 and changed after stays fixed).
  Decided (human, 2026-11-15, as recommended): yes; forms built on 1.0 would otherwise meet a property that changed kind under the same address.

## Human steps
None.

## Result
Done 2026-11-15. `ResourceUpdate.type` (optional); `ResourceService.update(…, type_iri=None)` → `_new_type`: after the row lock and
the stale check, before validation and any write; only `owl:DatatypeProperty` ↔ `owl:ObjectProperty` (`CHANGEABLE_TYPES`), else
409 `resource.type_fixed`; `ReleaseService.contains` (every release) → 409 `resource.type_released`; the same type is no change.
Links rebuilt by `_write_links` with the new type. Generated client, de + en texts. Tests: `tests_resources_service.py`
(`TestTypeChange`: both directions with link drop, two releases, class/concept/unknown targets, same type, stale base),
`tests_resources_api.py` (`test_type_change_matrix`, class → 409 via API).

## Review
2026-11-15, Claude Opus 5.5 (batch review Foundation). Verdict: **pass**.
- Review focus: `_new_type` runs after `_require_writable`, `_foreign` and the row lock with the stale check, before validation and any write; only `owl:DatatypeProperty` ↔ `owl:ObjectProperty` (classes, concepts, records, unknown → `resource.type_fixed`); `ReleaseService.contains` checks every release of the project (`snapshot @> …`), test with two releases.
- Permissions: `test_type_change_matrix` (editor/owner allowed, viewer 403, anonymous 401, non-member of a private project 404) and class → 409 via API.
- Seams looked at: `_write_links` (link drop test), `useUpdateResource` (sends `type` with the read `updated_at`).
- Finding (left open): the switch keeps relation-only data (`inverseOf`, class ranges) → Q111.
