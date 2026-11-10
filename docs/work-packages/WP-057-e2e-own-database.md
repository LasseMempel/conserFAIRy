# WP-057: e2e against its own throw-away database

Status: ready

Tier: cheap   ·   Depends on: WP-020   ·   Size: S

## Goal
`make e2e` never touches the dev database: every run recreates and migrates its own database (`<dev db>_e2e`) and starts its own
backend and frontend on separate ports, so the dev servers can keep running and the dev data stays as it is. CI behaves the same.

## Background (today)
`make e2e` migrates the database from `DATABASE_URL` (the dev db) and Playwright reuses running dev servers (`reuseExistingServer: !CI`),
so the setup flow creates projects in the dev data, and a second run fails on taken slugs unless the db is reset.

## Read first
`Makefile` (`e2e`, `ensure-db`); `frontend/playwright.config.ts`; `frontend/e2e/global-setup.ts`; `frontend/vite.config.ts` (proxy);
`backend/core/management/commands/e2e_session.py` (guards); `.github/workflows/ci.yml` job `e2e`.

## Tasks
1. Management command `e2e_database` (`backend/core/management/commands/`): derives the e2e URL from `DATABASE_URL` by appending `_e2e`
   to the database name (F1), drops and creates that database through the `postgres` maintenance db (identifiers quoted with
   `psycopg.sql.Identifier`, no string-built SQL), prints the URL. Same guards as `e2e_session` (refuses without `DEBUG`/`E2E=1` and in
   production) and refuses any name that does not end in `_e2e`.
2. `make e2e`: `ensure-db` → `e2e_database` → `migrate` with `DATABASE_URL=<e2e url>` → `npx playwright test` with `E2E_DATABASE_URL` set.
3. Playwright: own ports (backend 8001, frontend 5174), never reuse servers (F2); backend started with `DATABASE_URL=$E2E_DATABASE_URL`
   and `E2E=1`; `global-setup.ts` passes the same URL to `e2e_session`. `playwright.config.ts` refuses to start without `E2E_DATABASE_URL`.
4. `vite.config.ts`: proxy target from `BACKEND_URL` (default `http://127.0.0.1:8000`), set to 8001 by the e2e web server; covers
   `/api`, `/_allauth`, `/accounts`.
5. CI job `e2e` unchanged except that it runs the new `make e2e` (the CI db gets its `_e2e` sibling). `frontend/README.md` and
   `docs/STATUS.md` updated.

## Acceptance criteria
- With `make dev` running and data in the dev db, `make e2e` passes twice in a row; dev db project count is unchanged.
- `e2e_database` refuses without `DEBUG`/`E2E=1` and for a name without `_e2e` (tests).
- CI `e2e` job green.

## Tests required
`core/tests` for `e2e_database`: URL derivation, refusal without the guard, refusal of a non-`_e2e` name. The e2e flow itself is the check.

## Out of scope
New e2e flows (WP-026), parallel workers, a separate e2e `.env`.

## Decisions (human, 2026-11-10: as recommended)
- **F1 Database:** name = dev db name + `_e2e` (`conserfairy_e2e`), dropped and recreated at the **start** of each run, left after the
  run for debugging. *Recommended.* Alternative: drop at the end too (no leftovers, but nothing to inspect after a failure).
- **F2 Servers:** e2e always starts its own servers on 8001/5174 (≈10 s extra per run) instead of reusing running ones. *Recommended* —
  a reused dev backend would write into the dev db again.

## Human steps
None.
