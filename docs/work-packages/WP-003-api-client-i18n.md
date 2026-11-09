# WP-003: Generated API client, i18n skeleton, frontend conventions

Status: ready

Tier: cheap   ·   Depends on: WP-001   ·   Size: S

## Goal
The frontend calls the backend only through a TypeScript client generated from the Ninja OpenAPI schema, all UI strings go through i18n (de/en),
and ESLint enforces the output-encoding rules of ADR-0018.

## Read first
`AGENTS.md` § Frontend conventions, `docs/adr/0018-*.md` § Output, `frontend/src/lib/auth-client.ts`, `frontend/src/hooks/use-session.ts`, `backend/core/api.py`.

## Tasks
1. Add `@hey-api/openapi-ts` (dev dependency, name it in the summary). Script `npm run api:generate` reads `http://127.0.0.1:8000/api/openapi.json`
   or a committed `frontend/openapi.json`; output in `frontend/src/api/` (generated, committed, excluded from lint and the size rule).
   Add `make api` at the root (exports the schema with `manage.py` and regenerates the client) so no running server is needed.
2. CI check: `make api` followed by `git diff --exit-code frontend/src/api` (the client is never stale).
3. Use the generated client for `/api/health` through a TanStack Query hook. Keep the generator setup reusable for a second spec: WP-004 generates
   the allauth client the same way.
4. i18n: `i18next` + `react-i18next` (dependencies, name them); `src/i18n/` with `de.json`, `en.json`; move existing UI strings there; language switch in the user menu.
5. ESLint: `react/no-danger: error`; a rule or test that fails on hardcoded user-visible strings is optional (document if skipped).
6. `frontend/README.md`: test conventions (file next to component, `*.test.tsx`, render with providers helper in `src/test/`).

## Acceptance criteria
- `npm run api:generate` is reproducible; CI fails when the committed client is stale.
- No `fetch(` outside `src/api/` and `src/lib/auth-client.ts` (grep check in `frontend/scripts/test.sh`; WP-004 removes the second exception).
- Switching language changes all visible strings of the dashboard shell.

## Tests required
Hook test for health with a mocked client; i18n test that renders a component in de and en.

## Out of scope
New pages, design changes, backend changes besides schema export.

## Human steps
None.
