# STATUS (2026-11-06)

Present tense, one page max. History goes to `CHANGELOG.md`. Update after every work package.

## Backend (`backend/`)
- Django 6, django-ninja (`/api/`, only `GET /api/health`), allauth headless with ORCID (`/_allauth/`, `/accounts/`). `core/models.py` is empty.
- Database: SQLite (until WP-002). Tests: `core/tests.py`, `core/tests_e2e_orcid.py`; `ruff` configured.
- Installed, unused: `rdflib` (for importers), `pyoxigraph`, `psycopg`. `pyproject.toml` has an obsolete uv workspace entry `schemas` (removed in WP-001).

## Frontend (`frontend/`)
- React 19, Vite 8, TypeScript 6, shadcn/ui, Tailwind v4, React Router 7, TanStack Query 5.
- Pages: dashboard shell, auth callback/error. Hand-written auth client `src/lib/auth-client.ts`.
- Vite proxy covers `/_allauth`, `/accounts` only (`/api` in WP-001). `scripts/test.sh` runs typecheck, lint, build; no vitest yet (WP-001).
- Not installed: generated API client, i18n (WP-003), RJSF/ajv (WP-019).

## Repo
- CI: `.github/workflows/ci.yml` runs `make setup && make test` on push/PR (made green in WP-001; PostgreSQL service in WP-002).
- Seeds: `fixtures/seeds/` (conservation thesaurus, KuR ontology, KuR shapes); they must follow `docs/import-formats.md` (pending changes listed there).
- Reference only: `docs/reference/` (Pydantic drafts, legacy property mappings).
- Namespaces of others (read via import/adapters, never re-minted for uploaded data): `https://www.w3id.org/archlink/terms/conservationthesaurus/`,
  `https://www.w3id.org/conservation/terms/` (metadata, ontology, shapes). Platform namespace: `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002).
