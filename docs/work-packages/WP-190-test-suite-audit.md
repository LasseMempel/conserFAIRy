# WP-190: Test suite audit

Status: draft   <!-- draft | ready | review | done. ready only on the human's instruction (AGENTS.md § Batch cycle). Agent sets review (review tier) or done. -->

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
- D1 New dev dependencies `pytest-cov`, `vulture` (backend, uv dev group) and `knip`, `@vitest/coverage-v8` (frontend dev); only
  used by `make test-audit`. Recommendation: yes; alternative: one-off runs without adding them (the method is then not repeatable).
- D2 Place in the batch order. Recommendation: its own line right after line 6 (after the demo on 2026-11-27, before the
  documentation CSV, which adds many tests to the record area this audit looks at most).

## Human steps
None.

## Result

## Review
