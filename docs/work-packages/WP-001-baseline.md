# WP-001: Baseline and repo hygiene

Status: ready

Tier: cheap   ·   Depends on: –   ·   Size: S

## Goal
A verified-green starting point with working test tooling on both sides, so every later package can rely on `make test`.

## Read first
`AGENTS.md`, `docs/STATUS.md`, `Makefile`, `backend/scripts/*.sh`, `frontend/scripts/*.sh`, `frontend/vite.config.ts`, `frontend/src/App.tsx`.

## Tasks
1. Run `make setup && make test`. Fix only what is broken; list failures in the summary.
2. `frontend/vite.config.ts`: add proxy `/api` → `http://127.0.0.1:8000` (same options as the existing entries).
3. `frontend/src/App.tsx`: remove the unused scaffold exports `iframeHeight` and `description`. Delete `.clineignore` (obsolete, was for the previous agent).
4. `backend/pyproject.toml`: remove `[tool.uv.workspace]` (member `schemas` has no `pyproject.toml`); run `uv lock` and confirm tests still pass.
5. Frontend tests: add `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`; configure in `vite.config.ts` (or `vitest.config.ts`); add `"test"` script; extend `frontend/scripts/test.sh` to run typecheck, lint, vitest, build. Add one smoke test: `App` renders the dashboard route with the session hook mocked.
6. Create `fixtures/` with `fixtures/csv/sample-vocabulary.csv` (about 15 concepts, 3 levels, header per ADR-0007, de + en labels). Do not copy large files; see Human steps.
7. Add `docs/` reference to the root `README.md` (one paragraph) and a `CHANGELOG.md` entry.

## Acceptance criteria
- `make test` passes from a clean checkout; the working tree stays clean afterwards.
- In `npm run dev`, a request from the browser to `/api/health` returns `{"status": "ok"}` through the Vite proxy.
- `vitest` runs in `frontend/scripts/test.sh`; the smoke test fails when `App` throws on render.
- `uv lock --check` passes without the workspace entry.

## Tests required
Frontend smoke test (above). No backend test changes unless step 1 reveals failures.

## Out of scope
Any feature code, models, Docker (WP-002), dependency upgrades.

## Human steps
- Commit the `docs/` folder and `AGENTS.md` to the repo before running agents, so every agent starts from them.
- Copy `scheme.ttl` and the KuR CSV into `fixtures/vocabularies/` (large files; the agent must not generate them).
- Q7: log in once with the ORCID sandbox and report whether the missing email breaks signup.
