# WP-010: Projects, memberships, permissions

Status: done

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

## Review
2026-11-06 · Claude Opus 5.5 (batch review, diff `reviewed..HEAD`)

Verified: `make test` green; permission matrix (endpoint × 7 actors × visibility) matches § Roles and permissions; 404 for private projects of
non-members in list and detail; last-owner, slug, duplicate-slug (409), CSRF tests present; all checks go through `core/permissions.py`;
services are classes; no fields outside the domain model (User fields deferred as Q22, good).

Findings:
1. **(must)** `core/services/projects.py:95-98` — the last-owner invariant is not concurrency-safe. `select_for_update().count()` emits a
   plain `SELECT COUNT(*)` without `FOR UPDATE` (checked with `CaptureQueriesContext`), and `_membership` locks only the target row.
   Two owners demoting/removing each other at the same time both see "one other owner" and both commit → project without owner.
   Fix: lock the project row first (`Project.objects.select_for_update().get(pk=project.pk)`) in `change_role`/`remove`, or materialize the
   locked owner rows (`list(owners)`) before counting. A test with two transactions is optional; at least the lock must be real.
2. **(should)** `core/schemas/projects.py:43,52` — `license` is a URI in the domain model, but the schema accepts any string (no URI check,
   no control-character check via `ShortText`). ADR-0018 requires URI checks on input. Add a shared `HttpUri` type to `core/schemas/fields.py`
   (http/https only) and use it; empty string stays allowed for "not set".
3. (minor) `core/services/projects.py:53` — slug change checks `exists()` and then saves; a concurrent create with the same slug ends in an
   unhandled `IntegrityError` (500) instead of 409. Wrap the save like `create` does.
4. (note) `list_projects` builds `ProjectPermissions` per project → one membership query per row (N+1). Fine at current scale; revisit when
   the list grows (annotate the role in `visible_projects`).
5. (question, answered) Anonymous users can read the member list (ORCID iDs and names) of public projects. Confirmed as intended by the
   human (2026-11-06).

Verdict: **changes** (finding 1, 2).

Fixes (2026-11-06, Claude Opus 5.5): 1 — membership changes lock the project row (`_managed_project`) and re-check the actor's permission after
the lock; test with two concurrent transactions (fails on the old code); 2 — `license` is `HttpUri` or empty; 3 — slug rename maps
`IntegrityError` to 409. 4 left as a note. Needs a re-review of the fix diff (fresh session or human) before `pass`.

Re-review of the fix diff (2026-11-09 · Claude Opus 5.5, fresh session, commit `5041d88` only):
`make test` green on PostgreSQL. 1 — fixed: `_managed_project` locks the project row (`SELECT … FOR UPDATE`) before the permission re-check,
and `add`/`change_role`/`remove` all go through it inside `transaction.atomic`; the two-transaction test would fail on the old code (the second
demotion only touched its own, unlocked row). 2 — fixed: `license` is `HttpUri | ""` (http/https, netloc, no whitespace, ≤ 2000; the column is
`TextField`). 3 — fixed: rename maps `IntegrityError` to 409.

New finding (outside the fix diff, found while checking finding 2):
6. **(must)** `core/schemas/projects.py:25` and `core/schemas/fields.py:20` — `SLUG_PATTERN.match` / `LANG_TAG.match` use Python `$`, which
   also matches before a trailing newline. `ProjectCreate(slug="abc\n", …)` and `languages=["de\n"]` are accepted (checked). The slug goes
   into platform URIs (ADR-0002) and into the tree `ETag` header (`api/resources.py:70`), the language tag into RDF literals. Fix: `fullmatch`
   (or `\Z`) in both validators, with test cases `"abc\n"` / `"de\n"`. The `lang` query parameter of the tree endpoint is not affected
   (pydantic's `pattern` uses the Rust regex engine; checked).
   (nit) `services/projects.py:61` — the `IntegrityError` message says `Slug None …` if a non-slug change ever hits a constraint; only `slug`
   is unique today, so harmless.

Verdict: **changes** (finding 6). Re-review only the fix for 6.

Fix for 6 (2026-11-09 · Claude Opus 5.5, applied by the reviewer at the human's request, no separate re-review): `fullmatch` in
`_check_slug`, `_check_lang` and — same bug class — `NotationGenerator.validate` (WP-012); tests for `"abc\n"`, `"de\n"`, `"ABC234\n"` fail on
the old code. Nit fixed (message uses `project.slug`). Verdict: **pass**.
