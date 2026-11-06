# STATUS (verified against the repo, 2026-11-04)

Replaces `plan/currentSetup.md`. Update after every work package.

## Backend (`backend/`)
- Django 6, django-ninja (`/api/`, only `GET /api/health`), allauth headless with ORCID (`/_allauth/`, `/accounts/`).
- Database: **SQLite** (`db.sqlite3`). `psycopg` is installed but unused. `core/models.py` is empty.
- Tests: `core/tests.py`, `core/tests_e2e_orcid.py` (mocked ORCID flow). `ruff` configured.
- Installed but unused: `linkml`, `pyoxigraph`. No `django-guardian` (decision: not used, see ADR-0005).
- Missing: Dockerfile/Compose, models, permissions, any domain API, i18n of backend messages.
- Note: `pyproject.toml` declares a uv workspace member `schemas`, which has no `pyproject.toml`. `uv lock --check` passes today; remove the entry in WP-001 if it is not needed.

## Frontend (`frontend/`)
- React 19, Vite 8, TypeScript 6, shadcn/ui, Tailwind v4, React Router 7, TanStack Query 5.
- Pages: dashboard shell, auth callback/error. Hand-written auth client `src/lib/auth-client.ts`.
- Vite dev proxy covers `/_allauth` and `/accounts` only. **`/api` is not proxied yet** (fix in WP-001).
- `frontend/scripts/test.sh` runs typecheck, lint, build. **No unit test runner installed** (vitest and Testing Library are missing).
- Not installed: RJSF, ajv, React Flow, i18n library, TanStack Table, tree/dnd library, generated API client.
- Leftovers: scaffold exports in `App.tsx` (`iframeHeight`, `description`), `.clineignore`.

## Data and schemas in the repo
- `schemas/Thesaurus zum KuR Metadatensatz` — CSV, 115 concepts. Columns: `notation`, `prefLabel@de/en`, `altLabel@de/en`,
  `definition@de/en`, `broader`, `Verpflichtungsgrad`, `Wiederholbar`, `Feldwert`, `unit`, `type` (widget JSON), `tree` (vocabulary JSON),
  `exactMatch`/`closeMatch`, `lido`, MMS/Spectrum mappings. This file is the source for the ontology project, not an app input format.
- `plan/pydantic schemes/` — draft Pydantic models (Concept, ConceptScheme, Label, Person, Annotation, dublinCore). Starting point for WP-011; not authoritative.
- `plan/pyoxygraph/` — two throwaway scripts; ignore.
- Project docs (not in repo yet): `scheme.ttl` (1021 concepts, one scheme, no polyhierarchy, depth 12, labels de/en/fr), `metadata.json`.
- The analysis snapshot was created with `git archive HEAD` (tracked files only, no `.git`, no ignored files such as `.env`, `node_modules`, `db.sqlite3`).

## Namespaces already in use
- `https://www.w3id.org/conservation/terms/metadata/` (metadata terminology)
- `https://www.w3id.org/archlink/terms/conservationthesaurus/` (conservation thesaurus)

Decision: platform projects use `https://www.w3id.org/conserFAIRy/{slug}/` (ADR-0002). The namespaces above stay with their owners and
are read through adapters or as uploaded projects (ADR-0008). `propertyMappings.json` is only a key → URI list for JSON → RDF conversion (mainly SKOS); the obsolete entry `…/archlink/conserFAIRy/authentification` must be removed (auth data is never stored in RDF; see WP-011).
