# conserFAIRy backend

Django 6 + django-allauth (headless ORCID login) + Django Ninja API.

## Setup

```bash
cp .env.example .env   # fill in your values
uv sync                # install dependencies
uv run python manage.py migrate
uv run python manage.py runserver
```

## Environment variables

All configuration is read from `.env` (see `.env.example` for descriptions):

| Variable | Purpose |
| --- | --- |
| `ENVIRONMENT` | `development` (default) or `production`. Production enables HTTPS-only cookies, HSTS and SSL redirect. |
| `SECRET_KEY` | Django secret key. **Required in production** — generate with `python -c "import secrets; print(secrets.token_urlsafe(50))"`. |
| `DEBUG` | Debug mode. Never `True` in production. |
| `ALLOWED_HOSTS` | Comma-separated hostnames allowed to serve the app. |
| `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` | Comma-separated frontend origins allowed for credentialed requests. |
| `FRONTEND_BASE_URL` | Base URL of the SPA (used for allauth headless redirect URLs). |
| `ORCID_CLIENT_ID` / `ORCID_CLIENT_SECRET` | ORCID OAuth credentials. |
| `ORCID_BASE_DOMAIN` | `sandbox.orcid.org` for testing, `orcid.org` for production. |
| `ORCID_MEMBER_API` | `True` only if you registered for the Member API, not the Public API. |

## Commands

Convenience scripts (create the venv, run tests, start the server):

```bash
./scripts/setup.sh   # install deps (uv sync) + migrate
./scripts/test.sh    # pytest + ruff, then clean __pycache__/.pytest_cache
./scripts/dev.sh     # runserver on 127.0.0.1:8000
```

Or directly:

```bash
uv run python manage.py check   # system checks
uv run pytest                   # run tests
uv run ruff check .             # lint
```

## Testing the ORCID handshake

`core/tests_e2e_orcid.py` exercises the full allauth OAuth flow — login
redirect, callback, token exchange and profile fetch — against a **mocked**
ORCID server (the `responses` library). No sandbox credentials or network are
needed, so it runs in CI.

## API

- `GET /api/health` — health check.
- `/_allauth/...` — allauth headless API (session, providers, OAuth redirect).

`core/tests.py` covers the health endpoint and the session/provider mechanics
the SPA depends on.

## Database

PostgreSQL only (ADR-0001). Set `DATABASE_URL` in `.env` (see `.env.example`); `make db` at the repo root
starts a local PostgreSQL in Docker on `127.0.0.1:5432`. Tests use the same server (pytest-django creates a test database).
