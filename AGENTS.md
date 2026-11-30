# AGENTS.md — conserFAIRy

Web app for creating, validating and sharing SKOS vocabularies and ontologies, and for documenting
conservation work with shacl-shape driven forms (FAIR data, LOD export). Monorepo: `backend/` (Django),
`frontend/` (React SPA), `docs/` (specs), `fixtures/seeds/` (seed data; published standards never edited, see `fixtures/seeds/README.md`).

## Read first — and only this
1. Your work package `docs/work-packages/WP-xxx.md`. Do only that package.
2. The files and **sections** it lists under "Read first". Do not read whole documents when a section is named.
3. `docs/adr/README.md` (one line per decision). Open a full ADR only if the package lists it or the index line is not enough.
4. `docs/STATUS.md` (one page, what exists today).

Do not read `CHANGELOG.md` (only prepend your entry), `docs/reference/` (unless listed), `docs/backlog.md` (ideas without a roadmap row),
`docs/archive/` (finished packages, roadmap rows and decided questions; open one only when a package cites its ID) or the whole domain model.
`docs/domain-model.md` is the only place where entities and fields are defined: never invent one; if you need one, stop and add it to `docs/open-questions.md`.
Accepted ADRs are changed only by the human. If one forces a workaround (special cases, lost data, much higher cost), propose an
amendment in the package's Decisions instead of building around it.

## Batch cycle
Work runs in batches the human starts. One batch = a handful of packages that fit together.
1. **Prepare** (human asks for the next batch): take the first line of `docs/roadmap.md` § Order of the next batches (the only place the
   order is written; propose changes to it, never skip it silently), write or update its package files (draft), and give the
   human **one list** of every decision and input they need, each with a recommendation. Do not implement yet.
   The list must be decidable without opening a package: per package one sentence on what it builds; per decision what the person
   will see or be able to do, the options with their consequence (what is lost, what grows, tier or size change), the recommendation
   and why. Name things by what they are on screen, not by package jargon; explain earlier terms in a half sentence.
   A package is size S or M (about 800 changed hand-written lines incl. tests); split anything larger by seam (API, UI, follow-up)
   before asking for approval. Tier `+review` is not a judgment call: see § Security-sensitive areas.
2. **Approve:** write the human's answers into the packages, `docs/open-questions.md` (and ADRs if a decision is architectural); move
   decided rows to `docs/archive/decided-questions.md`; move the previous batch's `done` package files to `docs/archive/work-packages/`,
   their roadmap rows to `docs/archive/roadmap-<period>.md` (its queue line already went at batch end). Set
   `Status: ready` only when the human told you to or agreed when you asked explicitly. Never set `ready` on your own judgment.
3. **Implement:** run `make next`; work only on packages under "Delegable now" (`Status: ready`, all dependencies `review` or `done`), one
   after another in dependency order, one commit series each. Never start a roadmap row without a file or with `Status: draft`.
   Per package: the **targeted tests** pass → `Status: review` if the tier contains `review`, otherwise `done`; update `docs/STATUS.md`
   (replace the line of the area you changed, add one only for a new area; never trim other lines for length, a warning is fine);
   prepend a `CHANGELOG.md` entry; then continue with the next ready package of the batch.
   Start every package with a fresh context (a fresh subagent, § Running a batch with subagents, or a new session / `/clear`): the package file and its "Read first" are the whole briefing.
   Targeted tests = the test files of the modules you changed and of their direct readers (§ Seams of the package), plus the cheap
   static checks of each side you touched: `ruff check . && ruff format --check .` (backend), `npm run typecheck && npm run lint
   && npm run format:check` (frontend); after an API change also `make api-check`. Not the full suites. Run `make format` before
   committing (`make test` fails on unformatted code).
   **Batch end:** if `make next` warns that `docs/STATUS.md` is over a page, compact it once (merge and replace lines, drop what a
   search finds) in a docs commit named after the batch. Then `make test` once, on a clean tree. A failure is fixed in a commit named after the package that caused it (two fix
   rounds, then stop and report). Report when the batch passes or you are blocked. The passing run marks the commit, so the pre-push
   hook does not run the suite again (docs-only commits after it are fine).
4. **Review:** the `review`-tier packages of the batch are reviewed together (`docs/review-checklist.md`) in a fresh session.
   A finding the reviewer leaves open becomes a row in `docs/open-questions.md` or the roadmap backlog; a note that lives only in the
   package file is lost. When every package of the batch is `done` (after the review, or after the batch-end `make test` if no
   package has `review` in its tier), the batch's line leaves the queue in `docs/roadmap.md` (`make next` fails until it does).
   Before a deployment, and after every third batch, the human starts a seam audit (pattern: `docs/audit/`); it includes a test pass
   on the areas of those batches (method: WP-190).
If nothing is delegable, **stop** and say which packages need to be written or approved (that is step 1).

## Running a batch with subagents (human, 2026-11-30)
"next" in a cleared session runs steps 3 and 4 of the whole batch without the human clearing between packages. The session that
received "next" is the **coordinator**: it does not implement or review itself and does not read diffs; it keeps only the reports.
1. Per delegable package, in dependency order and **one at a time** (one working tree, commits on `master`): start a fresh subagent
   (Agent tool, general-purpose) with the briefing "Implement `docs/work-packages/WP-xxx.md` by AGENTS.md § Batch cycle 3; read only its
   Read first; end with the report below". Every subagent runs on the coordinator's model (tiered models: Q186). After it
   returns, check `make next` and `git log` (status set, commits there), then append its row to `docs/metrics/agent-runs.csv` (tokens, tool calls, minutes from the completion notice; fix rounds, holds, own decisions from the report; the batch-end and review subagents fill the last two columns), then start the next one.
2. **Hold, don't guess:** a subagent that needs the human (a blocking spec question, a decision a package does not cover, two failed
   fix rounds, a change to an accepted ADR, a security doubt) stops without committing half work and reports the question. The
   coordinator asks the human (with the subagent's recommendation) and passes the answer to the **same** subagent (SendMessage), so
   its context is kept. Packages that depend on the held one wait; nothing else is skipped silently.
3. Batch end (compact STATUS, `make test` once, fix rounds) is one more subagent.
4. **Review:** when every package is `review` or `done` and `make test` passed, one fresh subagent runs `docs/review-checklist.md`
   over the `review`-tier packages (never the subagent that implemented them), including fixes, roadmap line and `reviewed` tag.
5. Push, pull and every other upstream action stay with the human (§ Workflow).

**Subagent report** (at most ~15 lines, nothing that is already in the package file or CHANGELOG): decisions taken on its own and
why; deviations from the tasks; unforeseen problems; deleted or rewritten tests with the reason; new open questions (IDs); seed
changes; new dependencies; things noticed outside scope. **Final report** of the coordinator to the human: per package one line
(status, commits), then only those items, merged, plus the review verdict and what is ready to push.

## Commands
- `make setup` / `make test` / `make dev` / `make next` (root). Backend: `backend/scripts/test.sh` (pytest + ruff).
  Frontend: `frontend/scripts/test.sh` (typecheck, lint, vitest, build). CI runs `make test` on every push and pull request except docs-only ones (`docs/`, `*.md`).
- Python is managed with `uv`; never use `pip install`. JS packages with `npm`.

## Engineering rules
- **Read before write.** Search the codebase for an existing helper/component before creating one.
- **Extend, don't copy.** Never create `foo_v2`; refactor the original (parameters, composition).
- **Size limits for hand-written code:** 300 lines per file, 50 lines per function or hook; a React component up to 120 lines, of
  which at most 50 are logic before its `return` (more logic goes into a hook; compose components from smaller ones where a part is
  reused or has its own state, not to meet the count). Before adding to a file or function above the limit, split it in a separate
  commit. Exempt: `frontend/src/components/ui/` (shadcn), `frontend/src/api/` (generated), migrations, test files (≤ 600), fixtures.
- Size limits, raw SQL, untouched standard seeds and unused dependencies are checked by `scripts/check_rules.py` (first step of `make test`);
  exceptions only in `scripts/check_rules_allow.json`, each with its reason or the package that removes it.
- **State in classes.** Shared state, domain services and DB access live in classes/services, not loose functions.
- **No dead code.** Delete instead of commenting out.
- **Several special cases → propose a general rule.** When a change would add another special case for one kind of thing and similar
  ones already exist for other kinds (about three or more), propose a general rule that covers them in the package's Decisions instead
  of adding the next one. Do not refactor on your own; the human decides.
- **Stay in scope.** Clean up only code you are changing anyway (types, duplicates in the same function). Anything else → note it in the summary.
- **Tests are part of the change.** Backend: `pytest` + `pytest-django`. Frontend: `vitest` + React Testing Library.
  Every new endpoint gets a permission test (allowed and denied).
- **A failing test is a question, not an order.** Before fixing a test your change broke, check what it asserts against the ADRs and
  the domain model: if it tests replaced behaviour, delete or rewrite it instead of bending code to keep it green; never add or keep
  production code that only tests use. Name every deleted or rewritten test with its reason in the summary. A test outside the
  package's seams that looks obsolete, duplicated or tied to implementation details → a row in `docs/open-questions.md`, not a fix.
- **No new dependency** without naming it and the reason in the summary.
- **User input** follows ADR-0018: validate on input, encode on output, no raw HTML, no string-built SQL/RDF/SPARQL.
- Specs, code, commits and comments are English. UI strings go through i18n (de + en), never hardcoded.

## Backend conventions
- Django 6, django-ninja at `/api/`, one `api` module per app; request/response schemas are Ninja/Pydantic schemas.
- Business logic in `services/` classes, not in views or schemas. Permission checks only in `core/permissions.py`. Graph traversal only in `GraphService`.
- Raw SQL only where the ORM cannot express it, always parameterized: recursive CTEs in `GraphService`, and pg_trgm search helpers
  (e.g. `RecordService.identifiers`, Q45).
- Settings come from `.env` via django-environ. Never hardcode secrets or hosts.
- Do not weaken anything in the production security block of `settings.py` (cookies, HSTS, CSRF).

## Frontend conventions
- Check `src/components/` and `src/components/ui/` before creating a component; add shadcn parts with `npx shadcn@latest add <name>`.
- Colors only via CSS variables; tokens live in the theme files `src/themes/*.css` (WP-028); no hex values elsewhere.
- UI text follows ADR-0023 and `docs/design/ui-glossary.md`: plain words on tier-1 screens, technical values in `TechnicalDetails`,
  one primary button per page (`PageHeader`); tier-1 screens get a no-technical-text test.
- Routes in `src/App.tsx`, layouts in `src/layouts/`, pages in `src/pages/` (compose, no inline logic), app components in `src/components/`.
- Server state with TanStack Query. API calls go through the generated clients in `src/api/` (app API: WP-003, allauth: WP-004); until those
  packages are done, the existing `src/lib/auth-client.ts` is the only exception. Never add other ad-hoc `fetch` calls.
- **Record forms** are generated from the profile's JSON Schema; never hardcode record fields. App dialogs (login, project settings) are normal components.

## Security-sensitive areas (tier `review`; run `docs/review-checklist.md`)
Auth, permissions/roles, `settings.py` security, file upload/import parsers, rendering of user-supplied text, outbound requests to external sources.
As paths (`scripts/wp_status.py` fails when commits of a package without `review` in its tier touch them): `backend/users/`,
`backend/core/permissions.py`, `backend/core/api/`, `backend/core/services/importers/`, `backend/core/services/links.py`,
`backend/djangoproject/settings.py`, `frontend/src/lib/urls.ts`, `frontend/src/lib/api-client.ts`, `frontend/nginx.conf`.
A package that adds or changes an endpoint is therefore always `+review`.

## Workflow
- Trunk-based: commit to `master`. One work package = one commit series. Use a branch only for spikes or risky experiments.
- **Upstream needs the human:** any interaction that changes the remote or the local code from it (`push`, incl. tags and force pushes;
  `pull`, `merge`/`rebase` of remote branches; PRs, releases) only with the human's explicit approval or mandate for that action.
  Read-only `fetch`/`status` are fine. Commit locally, then report what is ready to push.
- `make setup` installs a pre-push hook that runs `make test` unless `make tested` says this code already passed (docs-only pushes — `docs/`, `*.md` — run only `scripts/wp_status.py`); never bypass it (`--no-verify`) unless the human says so. CI runs the same on GitHub.
- `review`-tier packages are reviewed in **batches** (`docs/review-checklist.md`) on the diff since the git tag `reviewed`; push (after
  approval, see above) only once `make test` passes.
- **Seeds and example data follow the app** (Q109): the thesaurus and the CIDOC CRM files are never edited; the KuR ontology and
  profile are regenerated with `fixtures/build/build.py` (change the generator or its CSVs, never the output by hand), and the
  example project in `fixtures/examples/` is updated when the app changes. Name every planned seed change in the batch list
  (step 1) or in the report.
- If the spec is ambiguous or contradicts the code, do not guess: add the point to `docs/open-questions.md`. If it blocks the package, stop and
  ask; otherwise continue with the rest of the batch and list the question in the report.
- If the tests still fail after two fix rounds, stop and report instead of trying further.
