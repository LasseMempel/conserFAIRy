# WP-206: Own and foreign follow the namespace; every data model may build on others

Status: draft

Tier: strong+review   ·   Depends on: -   ·   Size: M (one commit series)
<!-- +review: changes what the reuse endpoints allow (`core/api/reuse.py` callers of `OntologyReuseService`). -->

## Goal
Whether an entry is the project's own or foreign is read from the project's namespace, not from `origin == reused` (ADR-0032 § 2), and
every editable ontology may build on releases of others and take elements from them (§ 3, Q150). A data model started empty can then
add CIDOC CRM later and pick CRM classes in "Based on" (WP-159).

## Read first
`docs/adr/0032-own-and-foreign-by-namespace.md`; `backend/core/services/resources.py` (`_foreign`); `backend/core/services/resource_guards.py`
(`_foreign`); `backend/core/services/ontology_checks.py` (the `reused` line); `backend/core/services/ontology_reuse.py` (`_require_reusing`);
`backend/core/services/identifiers.py` (`UriBuilder`); `frontend/src/lib/resources.ts` (`isForeign`, `mayEditResource`);
`frontend/src/hooks/use-reuse.ts` (`isReusing`).

## Seams
- `ResourceService` and `ResourceGuards` share one rule (today two copies of `_foreign`): one `OwnNamespace` (or a method on
  `UriBuilder`) both call; `core/tests_resources*.py`, `core/tests_reuse*.py`.
- Frontend readers of `isForeign`/`isReusing`: `builds-on.tsx`, `property-table.tsx`, `resource-body.tsx`, `resource-detail.tsx`,
  `use-ontology-filters.ts`; their tests follow (D1).
- Imports keep their effects at creation (`importers/base.py`: base release, namespace, re-minted concepts); `origin` stays stored.
- `continued` imports with entries outside the namespace: those become foreign (ADR-0032 Consequences): an importer test states it.
- Permissions sweep (`core/tests_permissions_sweep.py`) and the reuse endpoint permission tests (allowed and denied) stay green.

## Tasks
1. Backend: one own/foreign rule from the namespace (absolute `local_id` outside the effective namespace = foreign); `_foreign` in
   both services and `OntologyChecks` use it; `_require_reusing` checks only `kind == ontology` and not frozen (error code
   `reuse.read_only` for frozen, ADR-0027).
2. `ProjectService.create` with `builds_on`: origin `new` (D2).
3. Frontend (D1): `isForeign` and `isReusing` follow the same rule; "Builds on" is offered in every editable ontology.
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
- D1 **Where the rule lives for the frontend.** (a) The server sends `foreign` on resources and tree nodes (one rule, API change);
  (b) the frontend mirrors it from `effective_namespace` (no API change, the rule in two places). **Recommendation: (a)**.
- D2 **Origin of a data model created empty with "build on".** **Recommendation: `new`** (nothing was imported; the import list
  says what it builds on).

## Human steps
None.

## Result
