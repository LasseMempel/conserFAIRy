# WP-005: Custom user model with ORCID iD (Q22)

Status: review

Tier: strong+review (auth)   ·   Depends on: WP-010   ·   Size: S

## Goal
`AUTH_USER_MODEL` is a project user model with `orcid` and `display_name` as columns (domain model § Users and projects), filled from the
ORCID login. ORCID stays the only login route (decided 2026-11-09, Q22). Nothing reads the ORCID iD from allauth's `SocialAccount` any more.

## Read first
`docs/domain-model.md` § Users and projects (`User`); `backend/djangoproject/settings.py` (allauth block); `backend/core/services/users.py`,
`backend/core/testing.py`, `backend/core/tests_e2e_orcid.py`, `backend/core/admin.py`.

## Tasks
1. New app `users` with `User(AbstractUser)`: `orcid` (`CharField(19)`, unique, nullable: only `createsuperuser` accounts have none),
   `display_name` (`CharField(200)`, blank). `AUTH_USER_MODEL = "users.User"`. Admin registration (search by ORCID iD and name).
2. Migrations: `users/0001` creates the model; the existing `core` migrations already use `settings.AUTH_USER_MODEL`. Swapping the model needs
   a fresh database: add `make db-reset` (drops and recreates the local Compose database, then migrates) and document it.
3. `users/adapters.py: OrcidSocialAccountAdapter` (`SOCIALACCOUNT_ADAPTER`): on signup and on every ORCID login, set `orcid` = the ORCID uid
   and `display_name` from the ORCID name (given + family name, else credit name); refuse a login whose uid is not a valid ORCID iD.
4. `UserDirectory` reads `User.orcid`/`display_name` (no `SocialAccount` queries); `display_name()` falls back to the username.
5. Tests: model constraints, adapter (new user and returning user with a changed name), directory, existing permission tests unchanged
   (`core/testing.py` creates users with `orcid`).

## Acceptance criteria
- `make test` green on a fresh database; `make db-reset && make dev` works.
- A mocked ORCID login creates a `users.User` with `orcid` and `display_name`; a second login updates the name and keeps one user.
- `grep -rn SocialAccount backend/core` finds nothing outside tests of the login flow.

## Out of scope
Other login providers, profile data (avatar, affiliation), email handling (WP-004), frontend changes.

## Review focus
Adapter: the ORCID iD comes only from the verified social login, never from request data; uniqueness of `orcid`; no change to the production security block.

## Human steps
None (the agent resets the local and Docker databases, approved 2026-11-09).
