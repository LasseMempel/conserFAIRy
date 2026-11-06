# WP-010: Projects, memberships, permissions

Status: review

Tier: strong + review (authorization)   ·   Depends on: WP-002   ·   Size: M

## Goal
Authenticated users can create and manage projects (`vocabulary`, `ontology`, `documentation`) with roles and visibility as defined in `docs/domain-model.md` and ADR-0005.

## Read first
`docs/domain-model.md` § Users and projects, § Roles and permissions, § Field type conventions; `docs/adr/0005-*.md`, `docs/adr/0018-*.md` (input rules); `backend/core/api.py`, `backend/djangoproject/settings.py`.

## Tasks
1. Models `Project` and `Membership` in `core/models/` (package, one module per area) with all fields of § Users and projects (unique slug; unique (project, user); `kind` (incl. `profile`), `origin`, `visibility`, `status` incl. `staging`, `languages`, `revision`, `metadata`, `imports`; `title`/`description` as JSON language maps). `pinned_profile_release` is added in WP-016 (the `Profile` model does not exist yet). Migration.
2. `core/permissions.py`: one `ProjectPermissions` class with methods per action (`can_view`, `can_comment`, `can_edit`, `can_release`, `can_manage`, `can_delete`) implementing the matrix. Public projects: logged-in users act as contributors, anonymous users view only. Superusers act as owners.
3. Slug validation: lowercase letters, digits and hyphens, 3–40 characters, not in the reserved list (`api`, `admin`, `comments`, `terms`, `accounts`, `static`, `new`, …). Put the list in one constant.
4. Ninja API under `/api/projects`: create (creator becomes owner), list (only visible projects, filter by `kind`), detail, update (owner), delete (owner; refused with 409 if `status=released`), member list, add member by ORCID, change role, remove member. Invariant: a project always keeps at least one owner (409 otherwise).
5. Session authentication class for Ninja (Django session + CSRF for unsafe methods). `GET /api/health` stays open.
6. Update `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A parametrized test covers every endpoint × role (anonymous, viewer, contributor, editor, owner, other logged-in user, superuser) × visibility (private/public) and matches the matrix in the domain model.
- Last-owner removal and demotion are rejected; reserved/invalid slugs are rejected; duplicate slug returns 409.
- Private projects never appear in list or detail for non-members, and return 404 (not 403) to avoid leaking existence.
- Unsafe requests without CSRF token are rejected.

## Tests required
Permission matrix test (above), last-owner invariant, slug validation, CSRF.

## Out of scope
Resources, annotations, releases (the `released` check only reads `status`), frontend UI, invitations by email.

## Human steps
Review `core/permissions.py` and the API tests (or ask a stronger model to review them) before merging.
