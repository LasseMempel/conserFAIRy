# WP-149: Formatter in `make test`

Status: done

Tier: cheap+review   ·   Depends on: WP-084   ·   Size: S (hand-written; plus one generated reformat commit)

## Goal
Prettier and `ruff format` run at 120 characters and `make test` fails on unformatted code. The whole tree is reformatted once in a
commit listed in `.git-blame-ignore-revs`. What the reformat pushes over the WP-084 limits is allow-listed with the package that splits
it (WP-152 backend, WP-153 resource editor, WP-154 other frontend), so the allow-list only shrinks.

## Read first
`frontend/.prettierrc`, `frontend/.prettierignore`, `frontend/package.json` (`format`); `backend/pyproject.toml` (`[tool.ruff]`);
`backend/scripts/test.sh`; `frontend/scripts/test.sh`; `scripts/check_rules.py` (`RuleCheck.__init__`, allow-list);
`scripts/check_rules_allow.json`; `AGENTS.md § Batch cycle` (targeted tests line); `frontend/openapi-ts.config.ts` (`postProcess`).

## Seams
- Generated clients: `openapi-ts` post-processes with Prettier and the repo config, so `src/api/` changes in the reformat and
  `make api-check` must still pass afterwards (regenerate → no diff).
- `check_rules.py`: line counts grow (measured at Prepare: 20 new violations, see Tasks 4); the allow-list gets a `files` key next to
  `functions`; stale entries fail as today (script test).
- Seeds: `fixtures/build/build.py` is reformatted; its output must not change (`build.py` run → `git diff --exit-code fixtures/`).
  The thesaurus and CIDOC files are not touched (not Python/TS).
- Security-sensitive paths (`backend/users/`, `core/api/`, importers, `settings.py`, `lib/urls.ts`, `lib/api-client.ts`) change in
  the reformat commit only; hence `+review` (`wp_status.py` rule), the review checks the diff is formatting only.
- CI: runs `make test`, so the checks come with it; no workflow change.

## Tasks
1. Config: `.prettierrc` `printWidth: 120`; `backend/pyproject.toml` `line-length = 120`, `[tool.ruff.format]` excluding
   `*/migrations/*` (D4); `package.json` `format:check` (`prettier --check "**/*.{ts,tsx}"`); root `Makefile` target `format`
   (both formatters, incl. `scripts/` and `fixtures/build/` with the backend's ruff, D5).
2. Checks: `backend/scripts/test.sh` runs `ruff format --check` (backend, `../scripts`, `../fixtures/build`) after `ruff check`;
   `frontend/scripts/test.sh` runs `npm run format:check` after lint.
3. Reformat commit: `make format` only, nothing else in it; then a commit adding its hash to `.git-blame-ignore-revs` (root) with a
   one-line comment; `git config blame.ignoreRevsFile .git-blame-ignore-revs` in `make setup` (`hooks` target).
4. `check_rules.py`: allow-list key `files` (path → reason, like `functions`); one pass/fail test in `scripts/tests/test_check_rules.py`.
   Allow-list every violation the reformat produces, reason "split in WP-15x" (Prepare count: backend `schemas/profiles.py`,
   `importers/mapping.py`, `owl.py`, `shacl.py`, `services/resources.py`, `edition.py::run` → WP-152; `resource-detail.tsx`,
   `shaped-forms.tsx::PropertyForm`, `registry-form.tsx::RegistryForm`, `field-input.tsx::FieldInput`,
   `editable-cell.tsx::CellEditor` → WP-153; the rest → WP-154).
5. `AGENTS.md`: targeted static checks gain `ruff format --check .` / `npm run format:check`, and "run `make format` before
   committing"; `docs/STATUS.md` § Repo line; `CHANGELOG.md`.

## Acceptance criteria
- `make test` passes; a deliberately unformatted line in a `.ts` file and in a `.py` file each make it fail (checked once by hand).
- `make api-check` passes; `fixtures/build/build.py` reproduces its committed output unchanged.
- `git blame` on a reformatted line shows the pre-reformat commit (with the setup config).
- The reformat commit's diff is formatting only: `ruff format` and Prettier guarantee AST equality; no hand edits in that commit.

## Tests required
`scripts/tests/test_check_rules.py`: `files` allow-list entry passes, stale `files` entry fails. Targeted tests of both sides.

## Out of scope
Any split (WP-152–154); E501 (D2); formatting `docs/`, Markdown, JSON or CSS (D3); a pre-commit hook.

## Review focus
The reformat commit contains only formatter output (re-run `make format` on its parent → same tree); the hand-written commits are
small; no security block in `settings.py` changed in meaning.

## Decisions
- D1: split the roadmap row by seam into WP-149, WP-152, WP-153, WP-154, all in this batch in that order. Decided (human, 2026-11-15, as recommended).
- D2: ruff E501 stays off; the formatter is the rule, long comments are wrapped when a line is touched. Decided (human, 2026-11-15, as recommended).
- D3: Prettier formats `ts`/`tsx` only (incl. `src/api/` and `components/ui/`); no CSS, JSON or Markdown. Decided (human, 2026-11-15, as recommended).
- D4: Django migrations are excluded from `ruff format`. Decided (human, 2026-11-15, as recommended).
- D5: `scripts/` and `fixtures/build/` are formatted and checked with the backend's ruff config. Decided (human, 2026-11-15, as recommended).

## Human steps
None. After the push, the GitHub blame view picks up `.git-blame-ignore-revs` by itself.

## Result
- Commits: `25cc91f` config, checks, `files` key; `614dc19` reformat (formatter output only, `make format` on `25cc91f` reproduces it,
  a second run changes nothing); `eb4f05d` API client regenerated (openapi-ts formats from its own collapsed output, so two calls
  differ from the reformat of the 80-column file; `make api-check` passes); a test fix (ruff format moves trailing `# noqa`
  comments of multi-line lambdas, E731 in three tests → nested `def`s); docs commit with `.git-blame-ignore-revs` and the
  allow-list (9 files, 11 functions, matching the Prepare count of 20).
- `fixtures/build/build.py` output: graph-isomorphic to the committed seeds, but not byte-equal: the generator serialises blank
  nodes in a varying order (also before the reformat). Seeds left as committed; Q114.
- `ruff check` of `fixtures/build/` shows 3 old findings (E401, E402, E731); not linted by design (README), unchanged.
- Hand checks: an unformatted line in `backend/core/apps.py` and in `frontend/src/lib/utils.ts` each fail their check;
  `git blame` with the setup config shows pre-reformat commits.

## Review
2026-11-15, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`.
- Reformat `614dc19`: `make format` re-run on a worktree of its parent `25cc91f` gives exactly the committed tree (437 files, no
  difference), so the commit is formatter output only; no migration touched; `settings.py` changes are quotes and line breaks only.
- Hand-written commits small: config/checks/`files` key (`25cc91f`, 40 lines; precedence of `-` over `|` in the stale-entry set
  expression is correct), test lambdas → nested `def`s (`633cd35`, same behaviour), docs/allow-list (`b5bfa77`).
- `eb4f05d` is generator output (`make api-check` part of the passing batch run). `make tested` confirms the batch-end run.
- Seams: `scripts/check_rules.py` readers (`make test`, `scripts/tests/test_check_rules.py`); Q114 records the non-reproducible seed build.
- Findings: none. Verdict: **pass**.
