# WP-053: Build on another ontology in the app (API)

Status: done

Tier: strong+review   ·   Depends on: WP-022, WP-114   ·   Size: M (one commit series)

## Goal
An ontology created in the app can build on a release of another ontology (for example a frozen CIDOC CRM): it records that release in
`imports` (ADR-0025 B3), takes chosen classes and properties from it as read-only reused elements (canonical URIs, ADR-0014/0020), and
adds its own subclasses and properties with the existing resource API. Today only a reused **file** import can do this. UI: WP-119.

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` § B1, B3; `docs/adr/0020-import-modes-and-namespaces.md` § Decision;
`docs/domain-model.md` § Users and projects (`origin`, `imports`); `backend/core/services/releases.py` (`imported`, `resources_by_uri`,
`latest`); `backend/core/services/resources.py` (`_foreign`, `bulk_create`, `delete`); `backend/core/services/projects.py` (`create`);
`backend/core/services/importers/ontology.py` (`_reference_platform_elements`, as pattern); `backend/core/permissions.py`.

## Seams
- `ResourceService._foreign` (reused elements read-only) → the copies are written through `bulk_create` with full-URI local ids, so the
  existing update/deprecate refusals apply; test: PUT on a copy → 409 `resource.reused_read_only`.
- `LinkBuilder` / `GraphService`: own classes with `subClassOf {ref: <copy>}` link inside the project; class tree shows copies as roots
  when their parents were not taken; test.
- `UpgradeCheck`/WP-110 will replace `imports` releases and update the copies → copies keep the release they came from (`imports` row);
  no extra field (domain model unchanged).
- `ReleaseService.imported` and `ProjectDetailOut.imports` → the new import is listed for readers of both projects only; test.
- Concurrent writes: adding/removing elements locks the `Project` row first (ADR-0024 A4); test with two adds of the same element.
- Private imported project: the caller must be able to read it; refusal is the same 404 for missing and unreadable (no existence leak);
  permission tests.

## Tasks
1. `services/ontology_reuse.py`: `OntologyReuseService(project, user)` with `add_import(release)`, `add_elements(release, uris)`,
   `remove_element(uri)`, `remove_import(project)`; copies come from the release snapshot (`resources_by_uri`), superclasses inside
   that release are added too (D3); removal refused while own elements reference the copy (D4) or while copies of that import remain.
2. `ProjectCreate` gains optional `builds_on: [{project, version}]` for `kind=ontology` (D1): the project is created with
   `origin=reused` and those `imports`; other kinds refuse it (422, coded).
3. API (editor+ for writes, readable for GET): `POST /api/projects/{slug}/imports` `{project, version}`, `DELETE …/imports/{project}`,
   `POST …/imports/{project}/elements` `{uris: [...]}` (≤ 200), `DELETE …/imports/{project}/elements?uri=`; error codes (ADR-0027).
4. `make api`; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- Create an ontology building on CRM release 1, add `E22`: the project has the import and a read-only `E22` copy with its CRM superclasses
  (test).
- An own class with `subClassOf` the copy is created through the existing resource API and appears under it in the tree (test).
- Removing `E22` while an own class extends it → 409 coded; after removing the own class it works (test).
- Viewer and non-member get 403/404 on every write; an unreadable imported project gives 404 like a missing one (permission tests).
- Only releases can be built on (unreleased project → 404/422 coded), one release per imported project (B3) (tests).

## Tests required
pytest: service (add/remove, superclasses, references block removal, lock); API permission tests allowed and denied per endpoint;
`make api-check`.

## Out of scope
UI (WP-119); moving to a newer release (WP-110); shipping CRM and its extensions (WP-120); searching all released
ontologies of the platform (FrankenOnt, backlog); building on a `new` project without a release; profiles (the form designer already
chooses which fields are asked and relabels them, D2); copying axioms beyond what `OwlMapper` keeps.

## Review focus
No existence leak of private projects through `builds_on` or the import endpoints; locks; that copies cannot be edited by any path.

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 "Extending" = a new ontology project with `origin=reused` that builds on one release per imported ontology (several possible, e.g.
  CRM + CRMsci), chosen at creation and addable later; elements are taken in as read-only copies, own elements are added as usual.
  Full file imports (frozen, continued, reused) stay as they are; usually users
  build smaller application ontologies on a release this way. Decided: yes.
- D2 Drop "hide/relabel in profile" from this row: the form designer already decides which fields are asked and has a label per field
  (`ProfileField.label`). Decided: yes.
- D3 Taking a class also takes its superclasses inside that release (connected tree); a property takes nothing extra (its domain/range
  stay links to the release's URIs). Decided: yes.
- D4 A reused element cannot be removed while own elements point to it (`subClassOf`, `subPropertyOf`, domain, range), like deletes in
  ADR-0020 projects. Decided: yes.
- D5 Split from the roadmap row: API here (+review), UI in WP-119. Decided: yes.

## Human steps
None.

## Review
2026-11-13, Claude Opus 5.5 (batch review Editing 2; WP-053 is the batch's only `review`-tier package). Verdict: **pass** after one small fix.

Seams looked at: `ResourceService._foreign`/`update`/`deprecate`/`delete`/`_local_id` (API creates mint notations, so a full-URI
"copy" cannot be forged through `POST …/resources`; every edit path of a copy, incl. WP-033 moves, goes through `update` → 409),
`ReleaseService.imported`/`resources_by_uri`/`uri_in`/`namespace`, `ProjectService.create` (a failed `builds_on` lookup rolls the
project back), `ProjectPermissions.visible_projects`, `LinkBuilder.resolve_uri` (Q96).

1. Existence leak: none found. `release()` answers the same `project.not_found` for missing and unreadable projects (also through
   `builds_on`); `release.not_found` only for readable ones; `imported()` and `ProjectDetailOut.imports` filter by readability. Tested.
2. Locks: every write of `OntologyReuseService` locks the project row before reading imports or copies (ADR-0024 A4); two adds of the
   same element serialize (`TestLocks`). The generic resource DELETE of a copy does not take that lock; it does the same referrer check
   as `remove_element`, so no new inconsistency.
3. Permissions: allowed/denied for 7 actors × private/public on all four endpoints; viewer/contributor 403, non-member of a private
   project 404 (`expected_write`).
4. `backend/core/services/ontology_reuse.py:23`: `MAX_ELEMENTS` was never used (the limit lives in `ReusedElementsIn`). **Fixed**:
   constant removed (dead code, no behaviour; no test possible).
5. Q95 (removal stricter than D4: other copies block too): confirmed; left to the human, row Q95.
6. Q96 (earlier copies keep `{uri}` links when the target is taken later): deferred to a follow-up, row Q96.
7. Note: an import of a project that later became private cannot be removed through `…/imports` by an editor without read access;
   row Q97.

Docs: STATUS.md and CHANGELOG updated by the implementer; STATUS trimmed two unrelated parentheses to stay at one page (no facts that
the code relies on). `make test` passed on the batch-end commit; rerun after the fix.
