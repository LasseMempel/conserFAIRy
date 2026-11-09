# WP-013: Releases and base releases

Status: ready

Tier: strong   ·   Depends on: WP-011, WP-027   ·   Size: M

## Goal
A project can be frozen into an immutable release snapshot; importers can create a base release automatically; other projects can pin releases.

## Read first
`docs/domain-model.md` § Resources and links (`Release`), § Releases and deprecation; `docs/adr/0004-*.md`, `docs/adr/0014-*.md` § Decision, `docs/adr/0020-*.md` § Published means "contained in a release";
`backend/core/services/resources.py`, `backend/core/permissions.py`.

## Tasks
1. Model `Release` (unique (project, version)). `version` is free text, 1–50 characters from letters, digits, `.` and `-`, starting with a letter or
   digit (decided 2026-11-09; imported `owl:versionInfo` values that do not fit are rejected by the importer with a clear message, WP-014); snapshot = all resources (local_id, type, status, replaced_by, data) + project metadata, sorted by local_id.
2. `core/services/releases.py: ReleaseService`: `create(project, version, user)`, `create_base(project, user, version="1")` (used by `frozen`/`continued` importers; version from `owl:versionInfo` if present, ADR-0020), `get_snapshot`.
   A project with a release gets `status=released`; slug becomes immutable (enforce in the project update path).
3. `ResourceService.delete` is refused (409, "deprecate instead") when any release of the project contains the resource ("published", ADR-0020); unpublished resources
   can still be deleted after a release. `deprecate` keeps working. Exception: foreign elements of a `reused` ontology are removed, never deprecated (WP-015).
4. API: `POST/GET /api/projects/{slug}/releases`, `GET …/releases/{version}` (snapshot download as JSON).
5. `frozen` projects and release snapshots: resource writes are refused (409) for everyone (domain model § Roles and permissions).

## Acceptance criteria
- Snapshot of the 1024-concept seed is created in under 2 s and is byte-identical on two runs (deterministic order).
- Releases are immutable (no update/delete endpoint; model `save` refuses changes).
- Permission tests: editor/owner may release; contributor/viewer/anonymous may not; private 404 rule.

## Tests required
Service tests (determinism, immutability, delete of published vs. unpublished resources), API permission tests.

## Out of scope
Diffs between releases, migration of records to newer releases, UI.

## Human steps
None.
