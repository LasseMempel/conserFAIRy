# WP-105: The app under a path prefix (`/conserfairy`)

Status: done

Tier: strong + review (auth callbacks, cookies, settings)   ·   Depends on: WP-002, WP-004   ·   Size: M

## Goal
One setting `URL_PREFIX` lets the whole app (SPA, API, allauth, ORCID callback, Django admin, static files) run under a path such as
`https://tools.leiza.de/conserfairy/`. Empty (the default, dev and tests) keeps today's behaviour at `/`. Q3.

## Read first
`docs/archive/decided-questions.md § Q3`, `docs/adr/0006-*.md`, `backend/djangoproject/settings.py` (cookie, CSRF, headless and static
blocks), `backend/djangoproject/urls.py`, `frontend/nginx.conf`, `frontend/Dockerfile`, `docker-compose.yml`, `frontend/vite.config.ts`,
`frontend/src/main.tsx`, `frontend/src/lib/api-client.ts`, `frontend/src/lib/auth-client.ts`.

## Tasks
1. Root `.env.example` and `backend/.env.example`: `URL_PREFIX=` (empty = root; production `/conserfairy`, no trailing slash, lowercase).
   `FRONTEND_BASE_URL` includes the prefix (`https://tools.leiza.de/conserfairy`).
2. `settings.py`: validate `URL_PREFIX` (empty or `/[a-z0-9-]+`); `FORCE_SCRIPT_NAME = URL_PREFIX or None`;
   `STATIC_URL = f"{URL_PREFIX}/static/"`; `SESSION_COOKIE_PATH` and `CSRF_COOKIE_PATH = f"{URL_PREFIX}/"`. Rename the cookies to
   `conserfairy_sessionid` / `conserfairy_csrftoken`, so other apps on the same host cannot collide with ours (their cookies at `/` would
   also be sent to us). The production security block stays unchanged.
3. `frontend/nginx.conf` becomes a template (`/etc/nginx/templates/*.template`, envsubst of the official image) or is generated at build
   time: serve the SPA under `${URL_PREFIX}/`, proxy `${URL_PREFIX}/(api|_allauth|accounts|admin|static)/` to the backend with the prefix
   **stripped** (Django adds it back through `FORCE_SCRIPT_NAME`), redirect `${URL_PREFIX}` → `${URL_PREFIX}/`. Keep the security headers
   in every location.
4. Frontend: Vite `base` = `${URL_PREFIX}/` (build time, read from the root `.env` like `VITE_THEME`); router `basename` from
   `import.meta.env.BASE_URL`; API clients' `baseUrl` = the prefix; `auth-client.ts` (`form.action`, `AUTH_CALLBACK_URL`) and the CSRF cookie
   name follow. Search `src/` for other absolute paths (`"/`, `href="/`, `window.location`) and route them through one helper.
5. `docker-compose.yml`: pass `URL_PREFIX` to the backend environment and as a build argument to `web`.
6. `docs/install.md`: how to try the stack under a prefix locally (`URL_PREFIX=/conserfairy make up` → `http://localhost:8080/conserfairy/`).

## Acceptance criteria
- `URL_PREFIX` empty: dev (`make dev`), stack and e2e behave as before; all tests green.
- `URL_PREFIX=/conserfairy make up`: `/conserfairy/` serves the SPA, deep links (`/conserfairy/p/<slug>`) reload, `/conserfairy/api/health`
  is ok, `/conserfairy/admin/` loads with styles, `/` gives 404 (nothing of ours outside the prefix).
- The ORCID provider redirect sends `redirect_uri=<host>/conserfairy/accounts/orcid/login/callback/` (sandbox login works end to end).
- Session and CSRF cookies carry `Path=/conserfairy/` and the new names.

## Tests required
Backend: settings tests for prefix validation, `FORCE_SCRIPT_NAME`, cookie paths/names; `reverse()` of the ORCID callback includes the
prefix. Frontend: router basename, API base URL and auth form action with and without prefix; CSRF helper reads the new cookie name.

## Out of scope
The public resolver (`/id/…`, WP-038), images and production compose (WP-106), Apache configuration (documented in WP-106).

## Review focus
CSRF still enforced (cookie name and header agree), cookies cannot leak to or be shadowed by other paths on the host, no open redirect
through the prefix redirect, allauth callback URLs match the ORCID registration exactly.

## Human steps
Register the sandbox redirect URI with the prefix to test step 4 of the acceptance criteria.

## Review
2026-11-12 · Claude Opus 5.5 (batch H) · `make test` green.
- Checked in the web image built with `URL_PREFIX=/conserfairy`: `/` and `/index.html` → 404, `/conserfairy` → 301 to the fixed path
  `/conserfairy/` (`absolute_redirect off`, no open redirect), deep links → 200, `/conserfairyx` → 404.
- CSRF: cookie `conserfairy_csrftoken` and `getCsrfToken()` agree, header unchanged (`X-CSRFToken`); another app's `csrftoken` is
  ignored (test). Cookie paths are `${URL_PREFIX}/`.
- The ORCID callback `reverse()` and the provider redirect's `redirect_uri` carry the prefix (tests). WhiteNoise strips
  `FORCE_SCRIPT_NAME` from `STATIC_URL` itself, so admin styles are served under the prefix.
- Note (no change): with the `rewrite`, nginx forwards the normalised URI instead of the raw one (`%2F` decoded, slashes merged).
  This does not matter today because URI-shaped ids travel in query parameters (`/resources/item?…`). New path parameters must not
  carry URIs.
- Note (no change): `Host $http_host` passes the client's host and port; Django's `ALLOWED_HOSTS` remains the check.

Verdict: **pass**.
