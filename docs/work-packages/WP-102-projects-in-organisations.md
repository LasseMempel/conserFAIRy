# WP-102: Projects in an organisation's namespace

Status: draft

Tier: strong+review   ·   Depends on: WP-096, WP-101, WP-119, WP-166   ·   Size: M (one commit series)

## Goal
Members create projects in their organisation; such projects live at `BASE_URI + segment + "/" + slug + "/"`, and organisation admins
become fallback owners (ADR-0026 C4–C6, C8).

## Read first
`docs/adr/0026-organisations-and-institutional-namespaces.md` (C4–C6, C8); `docs/adr/0002-uri-policy.md`;
`backend/core/services/identifiers.py` (`UriBuilder`, `parse` from WP-096); `backend/core/permissions.py`;
`backend/core/schemas/projects.py` (slugs, reserved list); `frontend/src/components/projects/create-project-dialog.tsx`.

## Tasks
1. Domain model: `Project.organisation` (set at creation, fixed).
2. `UriBuilder`: organisation segment in namespaces and URIs; `parse` understands it; version IRIs follow (WP-095).
3. Project create (and imports) take an organisation the user is a member of (C6); segments and slugs reserved against each other (C8).
4. Fallback owners (C5): when an organisation project would lose its last owner who is an organisation member (leaving the project,
   removal from the organisation), the organisation admins become ordinary owners, in the same transaction; the last-owner rule
   applies to personal projects only.
5. Frontend: "Belongs to" choice in the create dialog and the import flow (personal or one of my organisations); organisation name in
   project lists.
6. Built-on elements (WP-119): `hooks/use-reuse.ts` builds full URIs from `snapshot.project.namespace` / `effective_namespace`, which
   can differ from `ReleaseService.namespace` for organisation projects; make the UI use the backend's URIs (or namespace) so both match;
   test with an organisation project as the built-on source.
7. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A member creates `leiza`'s project `conservationthesaurus`; its concepts get `…/conserfairy/leiza/conservationthesaurus/<notation>`.
- A non-member cannot create a project in `leiza` (403); no project slug `leiza` can be created.
- An organisation admin who is no project member has no rights in it; after the last member-owner leaves, the organisation admins are
   its owners; a plain member never gets a role this way.

## Tests required
`UriBuilder` and `parse` with and without segment; create/import permission tests (member, admin, stranger, anonymous); implicit
fallback owners (leave, removal from the organisation, concurrent changes); reserved names; vitest for the create dialog choice.

## Out of scope
Moving existing projects (not planned, C4); reuse of a personal project into an organisation beyond the existing reuse import.

## Review focus
`parse` and permission checks for every URI and project path; fallback ownership is granted only on the two events and never to members or other organisations.

## Human steps
None (C5 decided).
