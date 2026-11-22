# WP-190: Test suite audit

Status: done   <!-- ready set by the human 2026-11-22 ("190 ready") -->

Tier: strong   ·   Depends on: -   ·   Size: M (one commit series: report and tooling only)

## Goal
A report in `docs/audit/` that says, per area, which tests no longer earn their place (replaced behaviour, duplicates, implementation
details, tests bent to pass) and which production code exists only for tests; each finding becomes a roadmap row or an open question.
The method is written down so the seam audit can repeat it on the areas of three batches (AGENTS.md § Batch cycle 4).

## Read first
`docs/adr/README.md`; `docs/audit/README.md` (pattern); `docs/audit/2026-11/05-duplication-and-bloat.md` (format of findings);
`AGENTS.md` § Engineering rules ("A failing test is a question, not an order"); `scripts/check_rules.py` (how a rule check is added).

## Seams
- `make test` and CI run time: tooling goes into an opt-in target (`make test-audit`), never into `make test` → none.
- Strict xfail markers of audit 2026-11 (`core/tests_audit.py`, `src/test/audit.test.tsx`) are open findings, not obsolete tests → left alone.

## Tasks
1. Tooling (opt-in `make test-audit`, output into the report folder, not committed raw):
   - per-test coverage (`pytest --cov --cov-context=test`, vitest `--coverage`): tests that cover no line no other test covers;
   - code only tests reach: `vulture` on `backend/` without test modules, `knip` on `frontend/src` (exports used only by `*.test.*`);
   - `pytest --durations=30` and the vitest slowest list.
2. Read the candidates against the ADRs (decisions an accepted ADR replaced: grep the test docstrings for their WP/Q ids) and
   classify each: keep, delete, merge, rewrite (asserts implementation instead of behaviour), or production code to drop.
3. Report `docs/audit/<yyyy-mm>-tests/README.md`: method, numbers before, findings grouped by area with file:line, and where each
   finding went (roadmap row per area or open question). No test or code is changed in this package.
4. `docs/audit/README.md` gets the test pass as a repeatable section (what the seam audit runs on its three batches).

## Acceptance criteria
- `make test-audit` runs locally and writes its raw output outside git; `make test` is unchanged.
- Every finding of the report is a roadmap row or an open question (README § Where each finding went).

## Tests required
None beyond the tooling running (the package changes no app code).

## Out of scope
Deleting or rewriting tests and code (follow-up rows, tier `+review` where they touch security-sensitive paths); the audit markers.

## Review focus
Not a review tier.

## Decisions
- D1 New dev dependencies `pytest-cov`, `vulture` (backend, uv dev group) and `knip`, `@vitest/coverage-v8` (frontend dev), used only
  by `make test-audit` (human, 2026-11-20: yes).
- D2 Own batch line after the demo lines, before the documentation CSV (human, 2026-11-20: yes; roadmap order line 7). Moved to line 2, right after the addresses batch (human, 2026-11-22).

## Human steps
None.

## Result
- Tooling: `make test-audit` → `scripts/audit-tests.sh` (pytest with `--cov-context=test` and `--durations=30`, vitest JSON and one
  coverage run per test file, vulture and knip with and without tests) and `scripts/audit_tests.py` (candidates into `summary.md`);
  raw output in `docs/audit/<yyyy-mm>-tests/raw/` (`.gitignore`), `frontend/knip.json`. About 7 minutes; `make test` unchanged.
- Dependencies (D1): `pytest-cov`, `vulture` (backend dev group), `knip`, `@vitest/coverage-v8` (frontend dev).
- Report `docs/audit/2026-11-tests/README.md`: 1,938 backend and 655 frontend tests; about 160 findings (35 delete, 58 merge,
  44 rewrite, 21 production code only tests reach, 5 slow seed groups). The four areas were read by four read-only sub-agents;
  their line numbers were re-derived from the test names, and the production-code findings were checked by grep.
- Rows WP-195–201 (roadmap § Test audit 2026-11 follow-ups, not yet in the queue), Q157–Q160.
- `docs/audit/README.md` (new): the audit pattern and the repeatable § Test pass.

## Review
