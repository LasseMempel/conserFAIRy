# WP-081: Deployment hardening

Status: done

Tier: strong + review (settings security, headers, admin)   ·   Depends on: WP-002   ·   Size: S

## Goal
An instance outside `DEBUG` refuses a placeholder secret key, the stack runs Django's deploy checks on every start, responses carry a
Content-Security-Policy, and the API specification is only served in `DEBUG`. Audit 02 § S-4, S-6, S-11; Q3.

## Read first
`docs/audit/2026-11/02-security.md § S-4, S-6, S-11`, `docs/archive/decided-questions.md § Q3`, `backend/djangoproject/settings.py`
(secret key check, headless block), `backend/docker-entrypoint.sh`, `frontend/nginx.conf`, `Makefile § setup`.

## Tasks
1. `settings.py`: apply the existing placeholder/length check of `SECRET_KEY` whenever `DEBUG` is false, not only in production (widens
   the production block, does not weaken it). `make setup` writes a generated key into the root `.env` when it still holds the placeholder.
2. `docker-entrypoint.sh`: run `manage.py check --deploy` before `migrate`; in production a check of level ERROR stops the start,
   warnings are logged.
3. `frontend/nginx.conf`: `Content-Security-Policy` in every location: `default-src 'self'; object-src 'none'; base-uri 'self';
   frame-ancestors 'none'; form-action 'self' https://orcid.org https://sandbox.orcid.org` (the provider redirect is a form post that
   ends at ORCID). Check fonts, logos, inline styles and the Django admin pages against it; relax only what is needed and say why.
4. `HEADLESS_SERVE_SPECIFICATION = DEBUG`; `make api` / `make api-check` keep working (they export the spec by management command).
5. `/admin/` stays proxied; production restricts it to the internal VPN at the LEIZA Apache (Q3). The Apache rule is documented in
   `docs/install.md` by WP-106; note it in `docs/STATUS.md`.

## Decisions (2026-11-12, Q83)
- ajv compiles the record form's schemas with `Function()`, so a CSP without `'unsafe-eval'` breaks every record form. Decided
  (human): `script-src 'self' 'unsafe-eval'` as a documented, temporary exception (never `'unsafe-inline'` for scripts); WP-109
  replaces ajv with a validator without `eval` and drops it. `style-src 'unsafe-inline'` for the `<style>` elements Radix and the
  theme toggle insert at runtime.

## Acceptance criteria
- `DEBUG=False`, `ENVIRONMENT=development`, `SECRET_KEY=change-me` → the backend refuses to start with a clear message.
- `make up` logs the deploy check; `curl -I` on `/`, `/assets/…` and `/api/health` shows the CSP header.
- With `DEBUG=False` the allauth OpenAPI spec route returns 404; `make api-check` is green.
- ORCID sandbox login and the Django admin still work in the browser with the CSP (no console violations).

## Tests required
Settings tests (placeholder refused whenever `DEBUG` is false, accepted in `DEBUG`), spec route 404 outside `DEBUG`.

## Out of scope
Rate limits (WP-080), the path prefix (WP-105), production compose (WP-106).

## Review focus
CSP not weakened with `unsafe-inline`/`unsafe-eval` for scripts; the production security block in `settings.py` unchanged apart from the
widened key check.

## Human steps
None.

## Review
2026-11-12 · Claude Opus 5.5 (batch H: WP-081, 105, 106, 107; diff `reviewed..9c738b3`) · `make test` green.
- CSP checked in the built web image (`curl -I` on `/conserfairy/`, `/conserfairy/assets/*.js`): header present in every location,
  `script-src` only adds `'unsafe-eval'` (Q83, removed by WP-109), no `'unsafe-inline'` for scripts. No `data:` images or fonts in the
  build. The Django admin templates contain no inline scripts or `on*=` handlers, so the admin works under `script-src 'self'`.
- `settings.py`: the production block is unchanged; the key check is only widened (`IS_PRODUCTION or not DEBUG`). Tests cover
  refusal outside `DEBUG`, acceptance in `DEBUG` and the spec route (200/404).
- Not checked by the reviewer: ORCID sandbox login in the browser (needs the registered redirect URI, human step).

Verdict: **pass**.
