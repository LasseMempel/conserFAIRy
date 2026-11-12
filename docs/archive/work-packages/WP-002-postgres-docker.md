# WP-002: PostgreSQL and Docker Compose

Status: done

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

## Review
2026-11-06 · Claude Opus 5.5 (batch review, diff `reviewed..HEAD`)

Verified: `make test` green (PostgreSQL); `docker compose up -d --build --wait` → SPA 200, deep link 200, `/api/health` ok,
admin CSS 200 via WhiteNoise; backend runs as uid 10001; no `.env` in the image, no secrets in `docker history`;
`make backup` dump restores into an empty database (`pg_restore` into a fresh db, 38 migrations rows). Cookie flags per environment are tested.
Production security block unchanged. New dependencies named.

Findings:
1. **(must)** `djangoproject/settings.py:41` — the production guard only rejects keys starting with `django-insecure`, but the root
   `.env.example:18` ships `SECRET_KEY=change-me`. `cp .env.example .env` + `ENVIRONMENT=production` starts with a known secret.
   Reject the placeholder too (e.g. minimum length ≥ 50 and not in a small known-placeholder set) and add a test case.
2. **(should)** `frontend/nginx.conf:34-37` — `add_header` inside `location /assets/` drops the server-level headers (nginx inheritance):
   JS/CSS responses have no `X-Content-Type-Options`/`X-Frame-Options`/`Referrer-Policy` (checked with `curl -I`). Repeat them in that
   location (or use an `include` snippet).
3. **(note, Q3)** `frontend/nginx.conf:4-7` passes a client-supplied `X-Forwarded-Proto` through, and `docker-compose.yml:43` publishes 8080
   on all interfaces. In production, a client that reaches nginx directly (bypassing the TLS proxy) can claim `https` and skip
   `SECURE_SSL_REDIRECT`. Acceptable for now; when Q3 is answered, bind 8080 to the proxy's interface only or let nginx set the header.
4. (nit) `Makefile`: `ensure-db` is missing from `.PHONY`.

Verdict: **changes** (finding 1, 2).

Fixes (2026-11-06, Claude Opus 5.5): 1 — production refuses `django-insecure…`, known placeholders and keys < 50 characters
(`settings.py`, parametrized test); 2 — security headers repeated in `location /assets/` (checked with `curl -I`); 4 — `ensure-db` in `.PHONY`.
3 stays open with Q3. Needs a re-review of the fix diff (fresh session or human) before `pass`.

Re-review of the fix diff (2026-11-09 · Claude Opus 5.5, fresh session, commit `5041d88` only):
`make test` green on PostgreSQL. 1 — `settings.py:41-46` rejects `django-insecure…`, the placeholder set and keys < 50 characters; both
shipped placeholders (`.env.example` `change-me`, `backend/.env.example` `change-me-in-production`) are refused; the production security
block is otherwise unchanged. 2 — `curl -I /assets/index-*.js` on the running stack returns `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options`. 4 — `ensure-db` in `.PHONY`. 3 stays open with Q3. No new findings.

Verdict: **pass**.
