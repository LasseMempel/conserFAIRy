# WP-084: Automatic rule checks

Status: done

Tier: cheap   ·   Depends on: WP-083   ·   Size: M (one commit series)

## Goal
The AGENTS.md rules that reviewers check by hand today are checked by `make test`: `scripts/check_rules.py` (size limits, raw SQL,
seed files untouched, unused dependencies) and a permission route sweep over every API operation. The unused `pyoxigraph` goes.
Shared test fixtures and the frontend API mock helper are split off into WP-147 (D1).

## Read first
`docs/audit/2026-11/04-agent-workflow.md § Rules that could be checked automatically`; `AGENTS.md § Engineering rules` (size limits),
`§ Backend conventions` (raw SQL); `scripts/wp_status.py` (style, `STATUS_WORDS`: the STATUS length check exists already);
`Makefile` (`test`); `backend/scripts/test.sh`; `backend/pyproject.toml`; `frontend/package.json`; `backend/core/conftest.py` (`world`).

## Seams
- `make test` and the pre-push hook (`scripts/tested.sh`): the new script runs in `make test` before the suites, so a failure stops
  early; CI (`ci.yml`) runs `make test` and therefore the script (shallow checkout: the seed check needs no history, D3).
- Every future package: a new file over the limit now fails `make test` instead of a review remark; the allow-list (D2) is the only
  way around, and adding to it is visible in the diff.
- Route sweep vs. new endpoints: it reads the live OpenAPI schema, so a new operation is covered without editing the test; an
  operation that is public on purpose is named in its allow-list with the reason.
- `pyoxigraph` removal: no import anywhere (checked); `uv.lock` changes; ADR-0001's later read model would add it back on purpose.

## Tasks
1. `scripts/check_rules.py` (new, standard library only, one class `RuleCheck` like `wp_status.py`):
   - size: hand-written files ≤ 300 lines (tests ≤ 600), functions ≤ 50 lines (`ast` for Python; for TS/TSX a brace-depth count of
     top-level `function`/arrow bodies, D4); exempt paths of AGENTS.md (`components/ui/`, `src/api/`, migrations, fixtures);
   - raw SQL: `connection.cursor`, `.raw(`, `RawSQL`, `.extra(` only in `core/services/graph.py` and `core/services/records.py`
     (pg_trgm helpers) — the list is the AGENTS.md rule;
   - seeds: no file under `fixtures/seeds/` modified or deleted compared with the commit that added it (D3);
   - dependencies: every runtime dependency of `pyproject.toml` and `package.json` (`dependencies`, not dev tools) is imported
     somewhere in `backend/`/`frontend/src/`, with an allow-list for plugins and CLIs (`gunicorn`, `psycopg`, `tailwindcss`, …).
   Output: one line per violation (`path:line rule`), exit 1 if any.
2. `Makefile` `test`: run `python3 scripts/check_rules.py` first. `scripts/check_rules_test.py` or `backend/core/tests_check_rules.py`
   (D5): one passing and one failing sample per rule (temporary directory).
3. `backend/core/tests_permissions_sweep.py` (new, the audit's 25-line sweep): for every operation in the OpenAPI schema with a
   `{slug}`: a private project answers 404 to a non-member; every non-GET answers 401/403 anonymous and 403 to a viewer; public
   reads allowed. Allow-list with reasons for the exceptions (exports `auth=None`, import endpoints without slug).
4. Remove `pyoxigraph` (`uv remove pyoxigraph`); STATUS line "Unused: `pyoxigraph`" goes.
5. `AGENTS.md § Engineering rules`: one line "checked by `scripts/check_rules.py`"; `docs/STATUS.md` § Repo; `CHANGELOG.md`.

## Acceptance criteria
- `python3 scripts/check_rules.py` passes on the current tree (with the allow-list, D2) and fails on each sample violation (tests).
- `make test` runs it; a file of 301 lines in `backend/core/services/` makes `make test` fail (test of the script, not of make).
- The route sweep covers every `{slug}` operation of `openapi/app.json` and passes (pytest).
- `pyoxigraph` is gone from `pyproject.toml` and `uv.lock`; backend tests pass.

## Tests required
pytest (or a plain unittest for the script, D5): one pass/fail pair per rule; `tests_permissions_sweep.py`.

## Out of scope
Shared fixtures and the frontend mock helper (WP-147); bundle size budget and the "every `ServiceError` code has an i18n key" test
(audit 04 table, own rows if wanted); changes to `wp_status.py` (its rules exist).

## Decisions
- D1: split. The roadmap row also moves 30 `from core.tests_* import` lines into `conftest.py` and replaces the `vi.mock` list in
  34 frontend test files; together with the checks that is beyond M. Decided (human, 2026-11-15, as recommended): WP-147 "Shared test fixtures" (cheap, S),
  next to this one in the batch.
- D2: existing violations. A quick count finds no file over 300/600 lines; functions over 50 lines are not counted yet.
  Decided (human, 2026-11-15, as recommended): the first run writes no baseline; any function over the limit found is listed in the allow-list with the
  package that should split it (rows in the roadmap backlog), so the list only shrinks.
- D3: "seeds untouched". New seed files are fine (the CIDOC files arrived 2026-11-15); only changes to committed files count.
  Decided (human, 2026-11-15, as recommended): compare each file with its blob in the commit that added it (`git log --diff-filter=A`), skipped with a warning in
  a shallow CI clone; the pre-push hook has full history.
- D4: function length in TS/TSX without a parser dependency. Decided (human, 2026-11-15, as recommended): the brace count (approximate, no new dependency); a
  false positive goes on the allow-list.
- D5: where the script's tests live. Decided (human, 2026-11-15, as recommended): `scripts/tests/test_check_rules.py`, run by `backend/scripts/test.sh` through
  `uv run pytest ../scripts/tests` (no new tool).

## Human steps
None.

## Result
- `scripts/check_rules.py` (class `RuleCheck`, standard library) runs first in `make test`; exceptions live in
  `scripts/check_rules_allow.json` (keeps the script under its own limit; stale function entries fail, so the list only shrinks).
- First run: no Python file or function over the limits; 22 React components over 50 lines → allow-list, split by WP-148 (new
  roadmap row). Three KuR seed files differed from their first commit → Q109, decided by the human: only the thesaurus and the
  CIDOC CRM files are frozen.
- Raw SQL is checked in non-test backend code (tests use `connection.cursor` for statistics, Q101).
- Route sweep: a minimal valid request per operation, built from the live schema (an empty body answered 422 before any permission
  check). 173 cases: private → 404 for strangers (401 for anonymous writes), viewer and public-stranger writes → 403, public reads
  open, writes without slug need a login. Exceptions: `update_ontology_header` checks the kind first (run on an ontology
  project), `derive_profile` needs only read access (ADR-0019). Nothing was found.
- `pyoxigraph` removed (`uv remove`).
