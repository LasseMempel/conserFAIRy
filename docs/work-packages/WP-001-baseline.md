# WP-001: Baseline and repo hygiene

Status: ready

Tier: cheap   ·   Depends on: –   ·   Size: S

## Goal
A verified-green starting point with working test tooling on both sides and CI on GitHub, so every later package can rely on `make test`.

## Read first
`docs/STATUS.md`, `Makefile`, `.github/workflows/ci.yml`, `backend/scripts/*.sh`, `frontend/scripts/*.sh`, `frontend/vite.config.ts`, `frontend/src/App.tsx`.

## Tasks
1. Run `make setup && make test`. Fix only what is broken; list failures in the summary.
2. `frontend/vite.config.ts`: add proxy `/api` → `http://127.0.0.1:8000` (same options as the existing entries).
3. `frontend/src/App.tsx`: remove the unused scaffold exports `iframeHeight` and `description`. Commit the deletion of `.clineignore` (already removed in the working tree).
4. `backend/pyproject.toml`: remove `[tool.uv.workspace]` (member `schemas` has no `pyproject.toml`); run `uv lock` and confirm tests still pass.
5. Frontend tests: add `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`; configure in `vite.config.ts` (or `vitest.config.ts`); add `"test"` script; extend `frontend/scripts/test.sh` to run typecheck, lint, vitest, build. Add one smoke test: `App` renders the dashboard route with the session hook mocked.
6. Add `fixtures/csv/sample-vocabulary.csv` (about 15 concepts, 3 levels, header per ADR-0007, de + en labels). Do not touch `fixtures/seeds/` (real data, see its README).
7. CI: `.github/workflows/ci.yml` exists (runs `make setup` + `make test` on push and pull request). Make it pass: if `make setup` needs
   network secrets or an `.env`, use `.env.example` defaults; never add real secrets. Add a CI badge to `README.md`.
8. Add a `docs/` reference to the root `README.md` (one paragraph) and a `CHANGELOG.md` entry.

## Acceptance criteria
- `make test` passes from a clean checkout; the working tree stays clean afterwards.
- In `npm run dev`, a request from the browser to `/api/health` returns `{"status": "ok"}` through the Vite proxy.
- `vitest` runs in `frontend/scripts/test.sh`; the smoke test fails when `App` throws on render.
- `uv lock --check` passes without the workspace entry.
- The CI workflow is green on GitHub for the WP-001 commits.

## Tests required
Frontend smoke test (above). No backend test changes unless step 1 reveals failures.

## Out of scope
Any feature code, models, Docker (WP-002), dependency upgrades.

## Human steps
- Commit `docs/`, `AGENTS.md`, `fixtures/seeds/` and `.github/` before running agents, so every agent starts from them.
- GitHub → Settings → Branches: protect `master`, require the `ci` check and pull requests (CI cannot stop a direct push otherwise).
- Q7: log in once with the ORCID sandbox and report whether the missing email breaks signup.
