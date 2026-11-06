# STATUS (2026-11-06)

Present tense, one page max. History goes to `CHANGELOG.md`. Update after every work package.

## Backend (`backend/`)
- Django 6, django-ninja (`/api/`), allauth headless with ORCID (`/_allauth/`, `/accounts/`).
- `core` layout: `models/` (`Project`, `Membership`), `schemas/` (`fields.py` shared input types, `projects.py`), `services/` (`ProjectService`,
  `MembershipService`, `UserDirectory`, `errors.py` → HTTP status in `api/__init__.py`), `permissions.py` (`ProjectPermissions`), `api/` (routers).
- API: `GET /api/health`; `/api/projects` (list `?kind=`, create, detail, update, delete) and `/api/projects/{slug}/members[/{orcid}]`.
  Writes need a session + CSRF; private projects answer 404 to non-members. ORCID iDs come from allauth `SocialAccount` (no custom user model, Q22).
- Database: PostgreSQL 17 only (`DATABASE_URL`; local via `make db`). Static files via WhiteNoise. Tests: `core/tests.py`, `core/tests_e2e_orcid.py`; `ruff` configured; `uv lock --check` clean.
- Installed, unused: `rdflib` (for importers), `pyoxigraph`.

## Frontend (`frontend/`)
- React 19, Vite 8, TypeScript 6, shadcn/ui, Tailwind v4, React Router 7, TanStack Query 5.
- Pages: dashboard shell, auth callback/error. Hand-written auth client `src/lib/auth-client.ts`.
- Vite proxy covers `/api`, `/_allauth`, `/accounts`. `scripts/test.sh` runs typecheck, lint, vitest, build.
- Tests: vitest + React Testing Library (`vitest.config.ts`, setup in `src/test/setup.ts`, `renderWithProviders` in `src/test/render.tsx`); smoke test `src/App.test.tsx`.
- Not installed: generated API client, i18n (WP-003), RJSF/ajv (WP-019).

## Repo
- Docker: `docker-compose.yml` (db, backend = Gunicorn non-root, web = unprivileged nginx on :8080), `docker-compose.dev.yml` (db port for local dev).
  Make targets: `db`, `up`, `down`, `logs`, `backup`, `restore FILE=…`.
- CI: `.github/workflows/ci.yml` runs the roadmap check, `make setup` and `make test` on push/PR with a PostgreSQL service.
- Fixtures: `fixtures/csv/sample-vocabulary.csv` (15 concepts, 3 levels, ADR-0007 header). Seeds: `fixtures/seeds/` (conservation thesaurus, KuR ontology, KuR shapes); they must follow `docs/import-formats.md` (pending changes listed there).
- Reference only: `docs/reference/` (Pydantic drafts, legacy property mappings).
- Namespaces of others (read via import/adapters, never re-minted for uploaded data): `https://www.w3id.org/archlink/terms/conservationthesaurus/`,
  `https://www.w3id.org/conservation/terms/` (metadata, ontology, shapes). Platform namespace: `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002).
