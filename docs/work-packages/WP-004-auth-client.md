# WP-004: Auth client from the allauth OpenAPI spec; optional ORCID email

Status: done

Tier: strong+review (auth)   ·   Depends on: WP-003, WP-005   ·   Size: S

## Goal
The SPA talks to allauth headless through a client generated from allauth's own OpenAPI specification (no hand-written request code), and users
whose ORCID email is private can sign up (Q7).

## Read first
`backend/djangoproject/settings.py` (allauth block), `frontend/src/lib/auth-client.ts`, `frontend/src/hooks/use-session.ts`,
`frontend/src/pages/auth-callback.tsx`, `frontend/src/pages/auth-error.tsx`, `backend/core/tests_e2e_orcid.py`; the WP-003 generator setup.

## Tasks
1. `HEADLESS_SERVE_SPECIFICATION = True` is already set: export allauth's spec (`/_allauth/openapi.json`) in `make api` and generate a second client
   `frontend/src/api/allauth/` with the same generator as WP-003. Replace the request code in `src/lib/auth-client.ts` with a thin wrapper
   (CSRF token handling, session hook); delete what the generated client covers.
2. Email optional: `ACCOUNT_SIGNUP_FIELDS = ["email"]` (no `*`); the ORCID iD is the identity. Remove the `orcid_email_missing` workaround page and
   redirect; `User.email` may be empty; the user menu shows name and ORCID iD when there is no email.
3. Tests: mocked ORCID flow with and without public email (both create a user); session endpoint test unchanged.

## Acceptance criteria
- No hand-written `fetch` to `/_allauth` remains outside the generated client and the wrapper.
- A mocked ORCID login without email creates a user and logs in; with email, the email is stored.
- Production security block of `settings.py` unchanged.

## Out of scope
Production ORCID registration (needs the hosting address, Q3), profile data from ORCID.

## Review focus
CSRF handling in the wrapper, session cookie flags, no change to production settings.

## Human steps
Log in once with the ORCID sandbox with a private email and confirm.

## Review
2026-11-09 · Claude Opus 5.5 (batch WP-004, WP-005, WP-014; `docs/review-checklist.md`) · `make test` green.

1. Note (no change) — CSRF: `src/lib/api-client.ts` sends `X-CSRFToken` on every unsafe method for both generated clients; the ORCID redirect
   is a real form POST with `csrfmiddlewaretoken`. Cookies are `same-origin`. Session cookie flags and the production block are unchanged.
2. Note (no change) — no `fetch(` outside `src/api/` (`scripts/test.sh` enforces this); the session payload adds `orcid` through
   `HeadlessAdapter`, so it is in the spec and in the generated types.
3. Note (scope) — `SILENCED_SYSTEM_CHECKS = ["account.W001"]` (a consequence of the optional email) was committed with WP-014; the commit
   message says so. The system check only warned, so nothing failed.
4. Human step done 2026-11-09: sandbox logins with a public email (menu shows the email) and without one (menu shows the ORCID iD) both work.
   Logging in again requires logging out at sandbox.orcid.org too, because ORCID keeps its own session.
5. **Fixed** (found during the human step) — `frontend/src/pages/auth-callback.tsx`: allauth reports a failed provider login by redirecting
   to the callback URL with `?error=…`; the page ignored it and showed "unknown error". It now forwards the code to the error page. Test:
   `src/pages/auth-callback.test.tsx` (fails on the old code).

Verdict: **pass**.
