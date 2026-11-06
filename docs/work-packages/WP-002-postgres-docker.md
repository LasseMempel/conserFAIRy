# WP-002: PostgreSQL and Docker Compose

Status: review

Tier: strong + review (settings and cookies)   ·   Depends on: WP-001   ·   Size: M

## Goal
`docker compose up --build` starts a working, same-origin stack on PostgreSQL; development also uses PostgreSQL. SQLite is gone. ADR-0001, ADR-0006.

## Read first
`docs/adr/0001-*.md`, `docs/adr/0006-*.md`, `docs/adr/0018-*.md` (uploads: size limit setting), `backend/djangoproject/settings.py`, `backend/.env.example`, `backend/scripts/*.sh`, `frontend/vite.config.ts`.

## Tasks
1. `settings.py`: `DATABASES["default"] = env.db("DATABASE_URL")` (no SQLite fallback); add `STATIC_ROOT`; serve admin/static files with WhiteNoise (add dependency `whitenoise`, mention it in the summary). Keep the production security block unchanged.
2. `backend/Dockerfile` (python 3.13 slim, `uv sync --frozen --no-dev`, non-root user, Gunicorn) and `backend/docker-entrypoint.sh` (wait for DB, `migrate`, `collectstatic`, start).
3. `frontend/Dockerfile`: multi-stage; build the SPA, serve it with nginx; `frontend/nginx.conf`: SPA fallback to `index.html`; proxy `/api`, `/_allauth`, `/accounts`, `/admin`, `/static` to `backend`; forward `X-Forwarded-Proto`/`Host`.
4. `docker-compose.yml` (`db`, `backend`, `web`; healthchecks; named volume for Postgres; port 8080 for `web`) and `docker-compose.dev.yml` (exposes Postgres on localhost for local `make dev`).
5. `.env.example` at the root for compose; update `backend/.env.example` with `DATABASE_URL`, `BASE_URI`, `ENVIRONMENT`. No secrets committed.
6. Makefile targets: `up`, `down`, `logs`, `db` (start only Postgres for local dev), `backup` (`pg_dump` to `backups/`), `restore FILE=…`. `make test` must start/use a test database (compose `db` or `DATABASE_URL` env) and document which.
7. CI: add a `postgres:17` service to `.github/workflows/ci.yml` and set `DATABASE_URL` for the test job; CI stays green.
8. Update `backend/README.md`, root `README.md` and `docs/STATUS.md`.

## Acceptance criteria
- On a clean machine with Docker: `cp .env.example .env && docker compose up --build` → `http://localhost:8080/` serves the SPA, `/api/health` returns ok, `/admin/` loads with styles.
- Backend image runs as non-root; no secret or `.env` file is baked into an image (`docker history`/`docker run … env` check noted in summary).
- With `ENVIRONMENT=production` behind a TLS-terminating proxy, cookies are `Secure`; in the local profile they are not.
- `make test` passes against PostgreSQL; `db.sqlite3` is removed and ignored.
- `make backup` produces a dump that `make restore` loads into an empty database.

## Tests required
A settings test that fails if `DATABASES` is not PostgreSQL; existing auth tests green on PostgreSQL.

## Out of scope
Oxigraph, CI pipelines, TLS certificates, domain/reverse-proxy configuration of the target server (open question Q3).

## Human steps
Review the production settings and nginx config (security-sensitive); provide the Q3 hosting details later.
