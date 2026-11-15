# WP-149: Formatter in `make test`

Status: draft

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
- D1: split the roadmap row by seam: WP-149 (this, formatter), WP-152 (backend splits, `cheap+review`: touches importers),
  WP-153 (resource editor context + its components), WP-154 (other frontend splits, incl. the two allow-listed since WP-084).
  Reason: the reformat makes files grow ~40–70 % (resource-detail 216 → 371 lines); 20 violations plus a context are beyond M.
  Recommendation: yes, all four in this batch, in that order.
- D2: ruff E501 at 120. After the reformat 364 backend lines (comments, strings) are still over 120; the frontend has ~400 such
  lines, which Prettier does not wrap. Recommendation: leave E501 off; the formatter is the rule, long comments are wrapped when a
  line is touched anyway.
- D3: Prettier scope. Recommendation: `ts`/`tsx` as today (incl. `src/api/`, which the generator formats the same way, and
  `components/ui/`); no CSS, JSON or Markdown.
- D4: Django migrations. Recommendation: excluded from `ruff format` (generated; otherwise every `makemigrations` fails the check).
- D5: Python outside `backend/` (`scripts/`, `fixtures/build/`). Recommendation: formatted and checked with the backend's config.

## Human steps
None. After the push, the GitHub blame view picks up `.git-blame-ignore-revs` by itself.

## Result

## Review
