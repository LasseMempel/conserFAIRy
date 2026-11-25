# WP-208: Remove the CRM checks

Status: done   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: strong+review   ·   Depends on: -   ·   Size: S (one commit series; mostly deletions)
<!-- +review: removes the endpoint `GET /api/projects/{slug}/ontology-checks` (`backend/core/api/`). -->

## Goal
The ontology editor no longer checks own classes and properties against CIDOC CRM (WP-144): no hint badges, no hint count, no endpoint.
The app treats CRM like any other data model one builds on (human 2026-11-24: "lets drop these for now to follow the more generic
approach"; ADR-0029 § 2 and § 7 amended, ADR-0032).

## Read first
`backend/core/services/ontology_checks.py` (module docstring); `backend/core/api/resources.py` (`ontology_checks`);
`frontend/src/hooks/use-ontology-checks.ts`; `frontend/src/components/ontology/check-hint.tsx`; `docs/adr/0029-cidoc-crm-reference-model.md` § 2, § 7.

## Seams
- Readers of the checks query: `class-browser.tsx`, `property-table.tsx`, `resource-detail.tsx`; their tests lose the badge cases
  (deleted with reason: replaced behaviour, ADR-0029 § 7 amended); `check-hint.test.tsx` and `core/tests_ontology_checks.py` go.
- `useAddImport` and resource mutations that invalidate the checks query: the invalidation goes.
- `core/tests_permissions_sweep.py` lists every path operation: the removed one leaves it; `openapi/app.json` regenerated, `make api-check`.
- `NamingProperties` (`CRM` constant, ADR-0029 § 8) is not part of the checks and stays.
- i18n keys of the hints (`ontology.no_crm_*`, `ontology.term_property_unaligned`, hint count) go in de + en.

## Tasks
1. Backend: delete `OntologyChecks`, the endpoint and its schema (`OntologyChecksOut`); regenerate the OpenAPI file and the client.
2. Frontend: delete `use-ontology-checks.ts`, `check-hint.tsx` and their uses; remove the invalidations.
3. ADR-0029: § 2 → "The app works without CRM; no feature depends on building on CRM except the naming patterns of § 8"; § 7 →
   "Removed 2026-11-24 (WP-208): no CRM checks; generic checks may return later (backlog)." ADR index line updated.
4. `docs/STATUS.md` (drop "CRM hints (`OntologyChecks`) …" from the Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- `rg -n "OntologyChecks|ontology-checks|CheckHint|useOntologyChecks"` finds nothing outside `docs/archive/` and `CHANGELOG.md`.
- The KuR classes page shows no hint badges; `make api-check` passes.

## Tests required
Targeted tests of the changed readers; permissions sweep green without the removed path.

## Out of scope
Generic checks that work for any built-on model (backlog). The naming patterns (ADR-0029 § 8). Term classes (§ 4).

## Review focus
No dangling route, client function or cache key; nothing else reads the removed schema.

## Decisions
None open (removal decided by the human 2026-11-24; the ADR-0029 § 2 and § 7 text of Task 3 approved the same day).

## Human steps
None.

## Result
Done 2026-11-24. Deleted `OntologyChecks`, `GET /api/projects/{slug}/ontology-checks`, `OntologyChecksOut`/`OntologyCheckItem`,
`use-ontology-checks.ts`, `check-hint.tsx` and the `ontology.checks.*` keys (de + en); the `ontologyChecks` cache key left
`invalidateResources`. Also gone because only the checks used them: `ReleaseChain.live` and the `badge` slot of `ResourceTree`.
Deleted tests (replaced behaviour, ADR-0029 § 7 amended): `core/tests_ontology_checks.py`, `check-hint.test.tsx`,
`tests_release_chain.py::test_live_chain_reads_current_resources_and_imports` (tested the removed `live`). The readers' tests had no
badge cases. Text references updated in ADR-0032 (Consequences) and WP-206 (Tasks, Read first); the roadmap row and
`docs/audit/2026-11-tests/README.md` (history) still name the endpoint/test file.

## Review
2026-11-25, Claude Opus 5.5 (batch review "Graph overhaul", with WP-159). Diff `e27a83e`, `0b662a1`.
Seams looked at: `invalidateResources` (no `ontologyChecks` key left), `ReleaseChain` readers (`PropertyCandidates`, `profiles.py`,
`record_names.py`; none used `live`), `ResourceTree` callers (the `badge` slot had no other user), `tests_permissions_sweep.py` (reads the
live schema, so the removed path left it without an edit), the generated client (no `ontologyChecks` function).
`rg "OntologyChecks|ontology-checks|CheckHint|useOntologyChecks"` finds only the roadmap row and `docs/audit/2026-11-tests/README.md` (history).
1. `backend/core/services/property_candidates.py:39` — the `chain` parameter of `PropertyCandidates` (and its docstring naming
   `ReleaseChain.live`) was dead: `OntologyChecks` was its only caller (check 8, no dead code). **Fixed:** parameter removed; no
   behavioural test possible for a removed unused parameter, `tests_release_chain.py`/`tests_release_entries.py` green.
2. `frontend/src/hooks/use-reuse.ts:94` — `useAddImport`'s comment still said "the CRM hints are refetched". **Fixed** (comment only).
Verdict: **pass**.
