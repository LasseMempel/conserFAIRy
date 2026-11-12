# WP-101: Organisations, verified by a site admin, with members

Status: draft

Tier: strong+review   ·   Depends on: WP-010, WP-045   ·   Size: M (one commit series)

## Goal
Site admins create verified organisations; organisation admins manage their members by ORCID iD; memberships record their source so a
federated login can add memberships later without changing a permission check (ADR-0026 C1–C3).

## Read first
`docs/adr/0026-organisations-and-institutional-namespaces.md` (C1–C3, C5–C10); `docs/domain-model.md` § Users and projects,
§ Roles and permissions; `backend/core/permissions.py`; `backend/core/services/projects.py` (`MembershipService`, last-owner rule);
`frontend/src/components/members/`.

## Tasks
1. Domain model: `Organisation` (segment, name, identifiers, verified_by, verified_at), `OrganisationMembership` (role, source).
2. `manage.py create_organisation --segment --name --identifier … --admin <orcid>` (C7); refuses taken segments and identifiers.
3. `OrganisationService` and `OrganisationPermissions` in `core/permissions.py`; last admin cannot leave (C10).
4. API: `GET /api/organisations` (public, C9), `GET /api/organisations/{segment}`, members list/add/change/remove (organisation admins).
5. Frontend: organisation page (name, identifiers as links, public projects) and members dialog, reusing `members/` components.
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- Only the command creates organisations; the API offers no create.
- An organisation admin adds a member by ORCID iD; a member or stranger cannot (403/404).
- Two organisations cannot share a segment or an identifier IRI.

## Tests required
Command (taken segment, taken identifier, unknown ORCID); permission tests for every endpoint (admin allowed; member, stranger,
anonymous denied); last-admin rule; vitest for the organisation page (no technical text on tier 1).

## Out of scope
Projects in organisations (WP-102); federated login (WP-104); organisations as record values (WP-103).

## Review focus
No API path creates or verifies an organisation; `source` is never settable through the API; identifiers are validated IRIs and
encoded on output (ADR-0018).

## Human steps
Name the first organisations and their admins (C5–C11 decided except C5, which WP-102 needs).
