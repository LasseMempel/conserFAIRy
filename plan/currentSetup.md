# conserFAIRy — Current Setup

**Monorepo layout:** `frontend/` (SPA), `backend/` (Django), `schemas/` + `plan/` (ontology/thesaurus and design docs). Root `Makefile`/`dev.sh` orchestrate both.

## Frontend

- **Framework:** React 19 + TypeScript, Vite 8.
- **UI:** shadcn/ui (`radix-nova` style), Radix UI, Tailwind CSS v4, Lucide icons, Geist font.
- **Routing/state:** React Router 7, TanStack Query 5.
- **Auth client:** hand-rolled `src/lib/auth-client.ts` (official allauth JS client isn't on npm) using cookie/session requests to `/_allauth/browser/v1`; `useSession`/`useLogout` hooks wrap it.
- **Dev proxy:** Vite proxies `/_allauth` and `/accounts` to Django (`127.0.0.1:8000`) so requests are same-origin.
- **Tooling:** ESLint, Prettier (+ Tailwind plugin), `tsc` typecheck, build.

## Backend

- **Framework:** Django 6.
- **API:** Django Ninja at `/api/` (currently only `GET /api/health`).
- **Auth:** django-allauth with ORCID OAuth2 provider in **headless-only** mode. URLs: `/accounts/` (OAuth callbacks), `/_allauth/` (SPA auth API).
- **Database:** SQLite (`db.sqlite3`) currently configured; `psycopg` (PostgreSQL) is a declared dependency, and PostgreSQL/JSONB is the planned production DB. Core app has no models yet.
- **Dependencies:** Django, django-allauth[socialaccount], django-cors-headers, django-environ, django-ninja, linkml, psycopg[binary], pyoxigraph (planned RDF/SPARQL/triple store).
- **Dev/test:** pytest + pytest-django, `responses` for mocked ORCID E2E, Ruff; managed with `uv`.

## Auth / Security

- **Flow:** session-cookie auth via allauth headless; frontend calls `redirectToProvider('orcid', ...)` → ORCID → `/auth/callback` → `completeProviderSignup()`/`getSession()`.
- **ORCID scope:** minimal `/authenticate`; sandbox by default, configurable via env.
- **Cookies/CSRF:** `credentials: 'include'`, `X-CSRFToken` from `csrftoken`, `SameSite=Lax`; production enables HTTPS-only cookies, HSTS, SSL redirect, HttpOnly session cookie.
- **CORS:** `CorsMiddleware` with `CORS_ALLOW_CREDENTIALS=True` and env-driven allowed origins.
- **Config:** all via `.env` (`django-environ`): `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, CORS/CSRF origins, `FRONTEND_BASE_URL`, ORCID credentials.

## Middleware (Django)

CORS → Security → Sessions → Common → CSRF → Authentication → Messages → Clickjacking → allauth `AccountMiddleware`.

## Not Yet Implemented

PostgreSQL, `django-guardian`, RJSF/React Flow, pyoxigraph endpoints, and SKOS/CIDOC modelling are documented in `plan/` but not yet implemented in code.
