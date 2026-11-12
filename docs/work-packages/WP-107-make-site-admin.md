# WP-107: Make a site admin by ORCID iD

Status: review

Tier: strong + review (roles)   ·   Depends on: WP-005   ·   Size: S

## Goal
`manage.py make_site_admin <orcid>` turns the account of a person who signed in once with ORCID into a site admin (Django superuser
and staff, Q4); `--revoke` takes it back. Server admins no longer need a shell snippet. Q3.

## Read first
`docs/archive/decided-questions.md § Q3, Q4`, `backend/users/models.py` (`ORCID_REGEX`), `backend/core/management/commands/e2e_session.py`
(argument handling), `docs/install.md § 5. Site admins`.

## Tasks
1. `backend/users/management/commands/make_site_admin.py`: validate the iD with `ORCID_REGEX`; find the user by `orcid`; set
   `is_superuser` and `is_staff` (or clear both with `--revoke`); idempotent; clear error if no account has this iD yet ("sign in once
   with ORCID first"); refuse to revoke the last remaining superuser.
2. `docs/install.md § 5`: dev, stack and production commands; `createsuperuser` stays as the fallback account for the Django admin.

## Acceptance criteria
Promote, promote again (no change), revoke, unknown iD, malformed iD, last superuser: each gives the stated result and exit code.

## Tests required
One test per case above.

## Out of scope
An in-app admin area (WP-055, 056, 060, 101).

## Review focus
No way to promote by anything other than an exact, valid ORCID iD; revoke cannot lock the instance out.

## Human steps
None.
