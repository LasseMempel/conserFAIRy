# WP-147: Shared test fixtures

Status: done

Tier: cheap   ·   Depends on: -   ·   Size: M (one commit series; mostly deletions)

## Goal
Backend test modules get their shared fixtures from `conftest.py` instead of importing them from other test modules, and frontend
tests mock the generated API client through one helper instead of repeating the `vi.mock("@/api/app/sdk.gen")` list. Split from
WP-084 (D1 there); audit 05 #4.

## Read first
`docs/audit/2026-11/05-duplication-and-bloat.md` row 4; `backend/core/conftest.py`; `frontend/src/test/render.tsx`;
`frontend/src/test/fixtures.ts`; two of the frontend tests with the longest `vi.mock` lists (`grep -l 'vi.mock("@/api/app/sdk.gen"'`).

## Seams
- Test discovery: fixtures moved into `conftest.py` are found by every module; a fixture with the same name in two modules today
  must keep its behaviour where it differs (rename instead of merging, test run before/after: same test count).
- Frontend mocks: the helper returns typed `vi.fn()`s per SDK function; tests that assert calls keep their assertions. Same test count.
- Q98 (flaky tests under load) is not addressed here; no timing changes.

## Tasks
1. Move fixtures imported across modules (`from core.tests_* import …  # noqa`, 30 lines) into `backend/core/conftest.py` (or a
   `core/testing/` module imported by it when the conftest would pass 300 lines); delete the imports.
2. `frontend/src/test/api-mock.ts` (new): `mockApi()` for `vi.mock` with every SDK function as `vi.fn()`; replace the repeated lists in
   the 34 files.
3. `CHANGELOG.md`; `docs/STATUS.md` (Tests line).

## Acceptance criteria
- `grep -rn "from core.tests_" backend/core` finds nothing; `grep -rln 'vi.mock("@/api/app/sdk.gen"' frontend/src` finds only the
  helper (or its one call pattern).
- Backend and frontend test counts are unchanged; `make test` passes.

## Tests required
None new; the existing suites are the check (count before and after in the Result).

## Out of scope
Changing test behaviour, fixing flaky tests (Q98).

## Decisions
None.

## Human steps
None.

## Result
Done 2026-11-15.
- Backend: `ontology`, `setup`, `voc`, `vocab` moved to `core/conftest.py` (80 lines); constants and helpers imported across
  modules moved to `core/testing/profiles.py`, `records.py`, `vocabularies.py`, `locks.py`. Modules with their own `setup` or
  `ontology` fixture (`tests_profile_start`, `tests_property_candidates`, `tests_upgrades`, `tests_tree`) keep it; a module
  fixture overrides the conftest one. Name clash resolved by renaming: the WP-094 ontology is `DOMAIN_ONTOLOGY`.
  The `# noqa: F401/F811` lines for imported fixtures are gone. Collected test ids before/after: identical (1625).
- Frontend: deviation from task 2: no `src/test/api-mock.ts`; vitest's automock (`vi.mock("@/api/app/sdk.gen")` without a
  factory) already makes every SDK function a typed `vi.fn()` (via `vi.mocked`), so a helper would only wrap it.
  `privacy-route.test.tsx` sets its `listProjects` result inside the test (was in the factory). Test list before/after:
  identical (553 tests).
- Targeted: `pytest core/` 1578 passed, 12 xfailed; `ruff check`; vitest 553 passed; typecheck, lint; `check_rules.py`.
