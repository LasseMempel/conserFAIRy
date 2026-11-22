# Audits

An audit reads the app (or the areas of a few batches) without fixing anything. Its output is a folder `docs/audit/<yyyy-mm>[-topic]/`
with a `README.md` (summary, top findings, **Where each finding went**) and one file per task when there are several. Every finding
becomes a roadmap row (one per area; tier `+review` where it touches a security-sensitive path, AGENTS.md) or an open question; a
reproducing test is a strict xfail (`core/tests_audit.py`) or `it.fails` (`src/test/audit.test.tsx`) whose fix removes the marker.
Nobody reads an audit as a whole later: a package cites the section it needs.

| Audit | Scope |
|---|---|
| [2026-11](2026-11/README.md) | Whole app at `95a52ff`: correctness at seams, security, new-user walkthrough, agent workflow, duplication |
| [2026-11-tests](2026-11-tests/README.md) | Test suite (WP-190): tests that no longer earn their place, production code only tests reach |

## Seam audit
Before a deployment and after every third batch (AGENTS.md § Batch cycle 4), on the areas those batches changed
(`git diff --stat <tag of the last seam audit>..`): correctness across package seams, security of the changed paths, a walk through
the changed screens, and the test pass below. Pattern of the findings: `2026-11/05-duplication-and-bloat.md` (a table with evidence
`file:line`, size, risk and whether it is worth a package).

## Test pass
Repeatable part of every seam audit (method of WP-190). The tools only point; every candidate is read before it is classified.

1. `make test-audit` (opt-in, about 10 minutes; never part of `make test`). Raw data in `docs/audit/<yyyy-mm>-tests/raw/` (ignored
   by git), candidates in its `summary.md`:
   - backend coverage per test (`pytest --cov-context=test`, parametrized cases merged): tests without a production line of their
     own, and tests whose lines are a subset of another test of the same module;
   - frontend coverage per test file (vitest has no per-test contexts): statements no other file covers, files contained in another;
   - code only tests reach: `vulture` on `backend/` without the test modules minus `vulture` with them; `knip --production` minus
     `knip` on `frontend/src` (exports only `*.test.*` import);
   - the 30 slowest tests of each side.
2. Restrict the candidates to the areas of the audited batches; add every test those batches added or changed (`git diff --stat`).
3. Read each candidate and the production code it reaches. Check its WP/Q ids against the ADRs and `docs/archive/decided-questions.md`
   (a decision an accepted ADR replaced makes the test obsolete). Classify:
   - **keep** (not reported);
   - **delete**: replaced behaviour, unreachable, or the same assertion as another test;
   - **merge**: the same behaviour at two layers or near-copies, into one test or one parametrized test;
   - **rewrite**: asserts implementation (private names, internal call arguments, exact English `detail` where ADR-0027 makes the
     code the contract, CSS classes or pixels) instead of behaviour;
   - **production code only tests reach**: functions, parameters, branches, endpoints or exports no production path uses;
   - **slow**: an expensive seed or setup repeated per test where one shared run would do.
   Strict xfail / `it.fails` markers of an audit are open findings, never candidates. Endpoints count as used when the frontend calls
   their client function or links them (downloads) or an operator uses them (health check, management commands).
4. Report `docs/audit/<yyyy-mm>-tests/README.md`: method and numbers (tests per side, run time), findings by area with `file:line`,
   **Where each finding went**. Each area becomes one roadmap row (follow-ups delete and rewrite; no test or code changes in the audit).
