# WP-101: Organisations, verified by a site admin, with members (API)

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong+review   ·   Depends on: WP-010, WP-045   ·   Size: M (one commit series)

## Goal
Site admins create verified organisations with a management command; organisation admins manage members by ORCID iD through the API;
memberships record their source so a federated login can add memberships later without changing a permission check (ADR-0026 C1–C3,
C7, C9, C10). The UI follows in WP-184.

## Read first
`docs/adr/0026-organisations-and-institutional-namespaces.md` (C1–C3, C7–C10); `docs/domain-model.md` § Users and projects,
§ Roles and permissions; `backend/core/permissions.py`; `backend/core/services/projects.py` (`MembershipService`, last-owner rule);
`backend/core/api/` members endpoints of projects (pattern to follow); `backend/core/schemas/projects.py` (`Slug`, `RESERVED_SLUGS`).

## Seams
- Project slugs and organisation segments are reserved against each other (C8): project create refuses a taken segment, the command
  refuses a taken slug → tests on both sides (the project side is the only change outside the new files).
- `UserDirectory` (ORCID lookup) is shared with project members → existing members tests stay green.
- `make api-check`: new endpoints in the generated client.

## Tasks
1. Models + migration as in `docs/domain-model.md` § Users and projects: `Organisation`, `OrganisationMembership`.
2. `manage.py create_organisation --segment --name-de --name-en [--identifier IRI …] [--admin ORCID]`; refuses taken segments
   (also project slugs) and taken identifiers, unknown ORCID iDs; run again on an existing segment with `--admin`, it adds that admin
   (D2); never changes segment or identifiers.
3. `OrganisationService` (`core/services/organisations.py`) and `OrganisationPermissions` in `core/permissions.py`; membership
   changes lock the organisation row; the last admin cannot leave or be demoted (C10, code `organisation.last_admin`, ADR-0027).
4. API (`core/api/organisations.py`): `GET /api/organisations` and `GET /api/organisations/{segment}` (public, C9: name, identifiers,
   public projects later via WP-102); `GET/POST /api/organisations/{segment}/members`, `PATCH/DELETE …/members/{orcid}` (organisation
   admins; members list also for members). `source` is output only, always `manual`.
5. Project create refuses a slug that is an organisation segment (`project.slug_reserved`).
6. `docs/STATUS.md` (new line: organisations), `CHANGELOG.md`.

## Acceptance criteria
- Only the command creates organisations; the API offers no create, rename or verify.
- An organisation admin adds a member by ORCID iD; a member or stranger cannot (403), anonymous 401.
- Two organisations cannot share a segment or an identifier IRI; no project slug equals a segment and vice versa.

## Tests required
Command (taken segment, taken slug, taken identifier, invalid IRI, unknown ORCID, re-run adds admin); permission tests for every
endpoint (admin allowed; member, stranger, anonymous denied where not public); last-admin rule incl. demotion.

## Out of scope
UI (WP-184); projects in organisations (WP-102); federated login (WP-104); organisations as record values (WP-103).

## Review focus
No API path creates or verifies an organisation; `source` is never settable through the API; identifiers are validated http(s) IRIs
and encoded on output (ADR-0018); the reserved-names check holds both ways.

## Decisions
- D1 Domain model (written at approval): `Organisation`: segment (unique, slug pattern, immutable), name (lang map, like
  `Project.title`), identifiers (JSONB list of http(s) IRIs, each in at most one organisation, checked by the service), verified_by
  (FK User, nullable: the site admin who ran the command, `--verified-by <username>`), verified_at. `OrganisationMembership`:
  organisation, user, role (`admin`|`member`), source (`manual`|`federation`), unique (organisation, user). Decided (human,
  2026-11-20): as written; in `docs/domain-model.md`.
- D2 `create_organisation` re-run with `--admin` adds an admin to an existing organisation (the demo needs it after the first sign-in,
  WP-185). Decided (human, 2026-11-20): yes.

## Human steps
Name the first real organisations and their admins (not needed for the demo).

## Result
- Models `Organisation`, `OrganisationMembership` (migration 0011); not registered in `/admin/` (only the command creates them).
- `manage.py create_organisation --segment --name-de --name-en [--identifier IRI …] [--admin ORCID] [--verified-by username]`:
  input validated by `OrganisationIn` (segment = `Slug`, so `RESERVED_SLUGS` hold too; identifiers http(s), not under `BASE_URI`
  (`organisation.platform_identifier`), deduplicated); refuses project slugs and taken segments (`organisation.segment_taken`),
  taken identifiers (`organisation.identifier_taken`), unknown ORCID iDs, `--verified-by` that is no superuser. Re-run on an
  existing segment with `--admin` adds (or promotes) that admin; a different name or identifier list is refused, the same is accepted.
- `OrganisationService` / `OrganisationMembershipService` (`core/services/organisations.py`), `OrganisationPermissions`
  (members list: members and site admins; manage: admins and site admins). Membership writes lock the organisation row; last admin:
  `organisation.last_admin` on demote and remove. New codes in the area `organisation` (de + en texts).
- API `core/api/organisations.py`: public `GET /api/organisations[/{segment}]` (segment, name, identifiers, `uri` =
  `UriBuilder.organisation_uri`, caller's `role`); `GET/POST …/members`, `PATCH/DELETE …/members/{orcid}` with session auth
  (anonymous 401, stranger and member 403 on writes, stranger 403 on the list). `source` is output only, always `manual`.
- `ProjectService.create` refuses an organisation segment as slug (422 `project.slug_reserved`).
- Tests: `core/tests_organisations.py` (new); `tests_permissions_sweep.py` got a `segment` placeholder (the sweep fills every path
  parameter); `tests_error_codes.py` got the area `organisation`.
- Not done here: a race between the command and a concurrent project create with the same name is not locked (only the command,
  run by hand, creates organisations).

## Review
2026-11-22, batch reviewer (Claude Opus 5.5), diff `reviewed..e1cb49e` (`docs/review-checklist.md`).
- Checks 1–13 pass. Review focus: no API route creates, renames or verifies an organisation (`test_the_api_offers_no_create_rename_or_verify`);
  `source` is output only (`OrganisationMemberIn` has no `source`; test); identifiers are `HttpUri` and not platform URIs, rendered
  only through `ExternalLink` (`safeHttpUrl`); the reserved names hold both ways (`ProjectService.create` checks segments, the
  command checks project slugs; tests on both sides). Every endpoint has allowed and denied tests (`tests_organisations.py`,
  permissions sweep); all checks go through `OrganisationPermissions` in `core/permissions.py`; membership writes lock the
  organisation row and re-check the actor after the lock.
- Seams looked at: `UserDirectory` (shared with project members), `schemas/projects.py::Slug`, `api/__init__.py` router order.
- Open: Q156 (a) the command/project-create race on one name is not locked (accepted note from the Result), (b) N+1 role query
  in `GET /api/organisations`.

Verdict: **pass**.
