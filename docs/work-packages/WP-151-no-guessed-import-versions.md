# WP-151: No guessed import versions

Status: done

Tier: strong+review   ·   Depends on: WP-120   ·   Size: S (one commit series)

## Goal
The ontology importer no longer guesses that an `owl:imports` IRI below a project URI is "another version" of it. Only
`seed_cidoc` names, for the unshipped CRM 7.1.2 and CRMsci 2.0, the shipped release to use instead. Answers Q110 (human,
2026-11-15: no guessing; fix the CIDOC seeds by hand; full version data comes later from ontology platforms such as TS4NFDI).

## Read first
`backend/core/services/importers/ontology.py` (`resolve`, `link_imports`); `backend/core/management/commands/seed_cidoc.py`;
`docs/import-formats.md § OWL ontology` (other versions of imports).

## Seams
- Upload API (`POST /api/projects/import/ontology`): an import of an unshipped version is now `unresolved` (test).
- `ImportSummary` note for `other_version`: unchanged, the status now comes only from the seed (existing vitest).
- `seed_demo`: runs `seed_cidoc`; CRMarchaeo and CRMtex still import CRM 7.1.3 and CRMsci 3.2 (existing seed test).

## Tasks
1. `OntologyImportService.resolve`: drop the parent-IRI fallback. `link_imports(project, iris, instead=None)`: `instead` maps an
   import IRI to the project IRI whose latest visible release stands in for it, status `other_version`.
2. `seed_cidoc`: `INSTEAD = {CRM 7.1.2 → CRM, CRMsci 2.0 → CRMsci}` passed to the second pass.
3. `docs/import-formats.md`; `docs/STATUS.md`; `CHANGELOG.md`; Q110 to `docs/archive/decided-questions.md`.

## Acceptance criteria
- An upload importing `…/cidoc-crm/7.1.2/` while only 7.1.3 exists reports it `unresolved` and links nothing (test).
- After `seed_cidoc`, CRMarchaeo imports CRM 7.1.3 and CRMsci 3.2 with status `other_version` (test).

## Tests required
pytest: `tests_ontology_import.py` (unresolved instead of guessed; `link_imports` with `instead`), `tests_seed_cidoc.py`.

## Out of scope
Version data from ontology platforms (later).

## Review focus
`instead` only from the seed command, never from request data; resolution still only among visible projects.

## Decisions
- D1, decided (human, 2026-11-15): no guessing (Q110).

## Human steps
None.

## Result
Done 2026-11-15 as specified. Tests: `tests_ontology_import.py::test_a_version_iri_of_a_missing_version_is_not_guessed`
(upload unresolved, `instead` only among visible projects), `tests_seed_cidoc.py` unchanged and green.

## Review
2026-11-15, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`. Seams looked at: callers of `resolve` (`prepare`, `link_imports`) and
`link_imports` (`seed_cidoc` only; no API passes `instead`); `_visible()` still filters `resolve` (test with a user who cannot see CRM);
`docs/import-formats.md` updated. Checks 4–9: no endpoint, settings or UI change; no network access. No findings.
Verdict: **pass**.
