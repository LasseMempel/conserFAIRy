# WP-206: Own and foreign follow the namespace; every data model may build on others

Status: done   <!-- ready set by the human 2026-11-26 ("If everything is decided set ready") -->

Tier: strong+review   ·   Depends on: -   ·   Size: M (one commit series)
<!-- +review: changes what the reuse endpoints allow (`core/api/reuse.py` callers of `OntologyReuseService`). -->

## Goal
Whether an entry is the project's own or foreign is read from the project's namespace, not from `origin == reused` (ADR-0032 § 2), and
every editable ontology may build on releases of others and take elements from them (§ 3, Q150). A data model started empty can then
add CIDOC CRM later and pick CRM classes in "Based on" (WP-159).

## Read first
`docs/adr/0032-own-and-foreign-by-namespace.md`; `backend/core/services/resources.py` (`_foreign`); `backend/core/services/resource_guards.py`
(`_foreign`); `backend/core/services/ontology_reuse.py` (`_require_reusing`);
`backend/core/services/identifiers.py` (`UriBuilder.is_own`, already used by the OWL export); `backend/core/services/projects.py`
(`create`, `_check_uri_change`); `frontend/src/lib/resources.ts` (`isForeign`, `mayEditResource`);
`frontend/src/hooks/use-reuse.ts` (`isReusing`).

## Seams
- `ResourceService` and `ResourceGuards` share one rule (today two copies of `_foreign`): both call `UriBuilder.is_own` with
  `project_namespace`; the OWL export already does (WP-179), so the three agree; `core/tests_resources_service.py`,
  `core/tests_resources_api.py`, `core/tests_ontology_reuse.py`, `core/tests_ontology_export.py`.
- Frontend readers of `isForeign`/`mayEditResource`/`isReusing` (D1): `class-table.tsx`, `property-table.tsx`, `resource-body.tsx`,
  `resource-detail.tsx`, `concepts-view.tsx`, `new-resource-button.tsx`, `builds-on.tsx`, `use-based-on.ts`, `use-entry-actions.ts`,
  `use-ontology-filters.ts`, `use-tree-move.ts`, `use-graph-edit.ts`; their tests follow (fixtures need `effective_namespace`).
- Namespace change before the first release (`ProjectService`, Q24): would turn own kept entries foreign (D3);
  `core/tests_projects.py`.
- Imports keep their effects at creation (`importers/base.py`: base release, namespace, re-minted concepts); `origin` stays stored.
- `continued` imports with entries outside the namespace: those become foreign (ADR-0032 Consequences): an importer test states it.
- Permissions sweep (`core/tests_permissions_sweep.py`) and the reuse endpoint permission tests (allowed and denied) stay green.

## Tasks
1. Backend: one own/foreign rule from the namespace (absolute `local_id` outside the effective namespace = foreign); `_foreign` in
   both services uses it (the CRM checks are gone, WP-208); `_require_reusing` checks only `kind == ontology` and not frozen (error code
   `reuse.read_only` for frozen, ADR-0027). A namespace change that would leave a kept entry outside the new namespace is refused
   (D3).
2. `ProjectService.create` with `builds_on`: origin `new` (D2).
3. Frontend (D1): `isForeign(project, localId)` reads `project.effective_namespace` (same rule as `UriBuilder.is_own`);
   `isReusing` becomes "an ontology that is not frozen" (rename to `mayBuildOn`); "Builds on" is offered in every editable ontology.
4. Domain model: `Project.origin` described as provenance (ADR-0032 § 4); ADR-0020 status line "amended by ADR-0032".
5. Tests (Tests required); `docs/STATUS.md` (Projects and Platform URIs lines), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- A `new` ontology adds the CRM release, takes `E22`, and `E22` is read-only in it; its own classes stay editable.
- A `continued` ontology's kept URIs inside its namespace stay editable; one outside it is read-only.
- A `frozen` project still refuses every write, also adding imports.

## Tests required
pytest: own/foreign rule (minted, kept inside, kept outside, other platform project); `add_import` for `new`, `continued`, `reused`
(allowed) and `frozen` (refused), each with a non-member (denied); edits of a taken element refused in a `new` ontology. vitest:
`isForeign` by namespace; "Builds on" shown for a `new` ontology.

## Out of scope
FrankenVoc and FrankenOnt themselves (WP-065, WP-180). The stale-match hint (WP-207). Renaming or removing `origin`.

## Review focus
That no write path still decides ownership by `origin`; a taken foreign element can never be edited or deprecated in any mode.

## Decisions
- D1 **Where the rule lives for the frontend.** (a) The server sends `foreign` on every entry it lists (resource, tree node, class
  and property rows, graph nodes): one rule, but four response shapes grow and the package passes M; (b) the frontend mirrors the
  one-line rule from `effective_namespace`, which `ProjectOut` already sends (no API change, the rule in two places, both tested
  on the same cases). **Decided 2026-11-26 (human): (b)**, the browser mirrors the rule.
- D2 **Origin of a data model created empty with "build on".** **Decided 2026-11-26 (human): `new`.** Open: keep "build on" at
  creation as a one-step shortcut (New project dialog, WP-159 "Make our own based on this") or remove it (adding "Builds on"
  later gives the same result). **Decided 2026-11-26 (human): keep** (it creates origin `new` with the import).
- D3 **Namespace change that would make own entries foreign** (only possible before the first release and while no minted URIs
  exist, i.e. a `continued` import with kept URIs). (a) refuse it (`project.namespace_fixed`, as for minted URIs); (b) allow it,
  the entries outside become read-only. **Decided 2026-11-26 (human): (a)**: a typo fix stays possible, silent loss of editability
  does not. Continuing a project in its own foreign namespace stays editable; converting it to conserFAIRy addresses is WP-219 (Q177).

## Human steps
None.

## Result
- One rule: `UriBuilder.owns(project, local_id)` (= `is_own` against the effective namespace); `ResourceGuards._foreign` uses it,
  and the duplicate guards in `ResourceService` (`_require_resources`, `_require_writable`, `_foreign`) are gone (it inherits them).
- `OntologyReuseService._require_editable_ontology`: `reuse.wrong_kind` (not an ontology), `reuse.read_only` (frozen).
- `ProjectService._turns_foreign` refuses a namespace change that moves a kept own URI outside (`project.namespace_fixed`).
- Frontend: `isForeign` reads `effective_namespace`; `isReusing` → `mayBuildOn` (ontology, not frozen).
- Error codes `resource.reused_read_only` / `resource.reused_not_deprecated` kept (names only; messages now say "foreign").
- Q179 (a take whose URI lies inside the own namespace would count as own): **decided 2026-11-26 (human): fix in the batch
  review** as a review fix commit of WP-206. `OntologyReuseService` refuses taking an element, and adding a release to build on,
  whose URIs lie inside this project's effective namespace (one error code, i18n de + en); pytest: refused for a project whose
  stored namespace contains the built-on model's, allowed otherwise.

## Review
2026-11-26, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`.
- Checks 1–10, 12, 13: pass. No write path decides ownership by `origin` any more (`rg "Origin.REUSED"`: importers only, at
  creation); `ResourceService` update/deprecate/delete, `PropertyRules.follow` and the OWL export all go through `UriBuilder.owns`
  / `is_own`. Permission tests for `add_import` (allowed and denied, every origin, frozen refused) are there.
- Seams looked at (check 11): `ResourceGuards._foreign` and its callers in `resources.py` and `properties.py`,
  `exporters/ontology.py`, `ProjectService.update` / `_check_uri_change`, `OntologyReuseService` (locks), `importers/base.py` and
  `importers/ontology.py`, frontend `isForeign` / `mayEditResource` / `mayBuildOn` readers.
- F1 (Q179, decided): a take, a built-on release or a "reused" file import whose addresses lie inside the own namespace made the
  copies own and editable. **Fixed:** `OntologyReuseService._require_outside_namespace` (take and `add_import`),
  `ProjectImportService.refuse_kept_inside` (reused import with an own namespace), one code `reuse.inside_namespace` (de + en).
  Tests: `TestInsideTheOwnNamespace`, `test_reused_refused_when_its_own_namespace_contains_the_elements` (fail on the old code).
- F2: the namespace check covered only own → foreign; a new namespace containing a taken copy turned it own. **Fixed:**
  `_turns_foreign` → `_changes_owner` (any kept URI changing side). Test: `test_refused_when_a_taken_foreign_uri_would_lie_inside`.
- F3: `ProjectService.update` read the project without a lock, so a take (or release) committed between the URI checks and the
  full `save()` slipped past them. **Fixed:** the update takes the project row (ADR-0024 A4). Test:
  `test_a_namespace_change_waits_for_a_take_and_then_refuses` (fails without the lock).
- F4 (pre-existing, left open): server and browser disagree on which local ids are absolute (`http`/`https`/`urn` vs any scheme),
  so WP-206 D1's mirrored rule differs for e.g. `tag:` URIs → **Q180** in `docs/open-questions.md`.
- Verdict: **pass** (F1–F3 fixed in the review fix commit, F4 open as Q180).

