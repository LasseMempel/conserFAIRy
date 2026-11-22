# WP-102: Projects in an organisation's namespace (API)

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong+review   ·   Depends on: WP-096, WP-101, WP-186   ·   Size: M (one commit series)

## Goal
Members create projects in their organisation; such projects live at `BASE_URI + segment + "/" + slug + "/"`, `UriBuilder.parse`
reads the segment, organisation admins become fallback owners, and the record search has the organisation group (ADR-0026 C4–C6,
C8; ADR-0028 § 6). UI and demo follow in WP-185.

## Read first
`docs/adr/0026-organisations-and-institutional-namespaces.md` (C4–C6, C8); `docs/adr/0002-uri-policy.md`;
`backend/core/services/identifiers.py` (`UriBuilder.parse`); `backend/core/services/links.py` (`_defining`);
`backend/core/permissions.py`; `backend/core/services/projects.py` (`ProjectService.create`, `MembershipService`);
`backend/core/services/record_search.py` (module docstring, groups); `backend/core/services/organisations.py` (WP-101).

## Seams
- Every `parse` reader (`links.py`, ontology import) now gets a `segment`; `_defining` and the import look up the project by
  (segment, slug) → links and import tests with an organisation project.
- `UriBuilder.conserfairy_namespace` is read by exporters, releases (version IRIs, WP-095) and `ReleaseService.namespace` → version IRI
  and export test of an organisation project.
- Imports (vocabulary, ontology, profile) create projects through `ProjectService.create` → one import test with an organisation.
- Organisation membership removal (WP-101 service) triggers fallback owners → service test.
- Record search groups (`project`, `readable`, `organisation`, `public`) → search test.

## Tasks
1. Domain model (at approval): `Project.organisation` (FK, nullable, set at creation, fixed). Migration.
2. `UriBuilder`: namespace `BASE_URI + segment + "/" + slug + "/"` for organisation projects; `parse` returns a named tuple
   `(segment, slug, local_id)` and accepts `segment/slug/local_id` when the first segment is an organisation segment (segments and slugs are reserved against each other, so one lookup decides; cache
   per `UriBuilder` instance); version IRIs follow.
3. Project create and imports take `organisation` (segment); only members of it (C6), else 403 `organisation.not_member`.
4. Fallback owners (C5): when an organisation project would lose its last owner who is an organisation member (leaving the project,
   removal from the organisation), the organisation admins become ordinary owners in the same transaction (project row locked, then
   organisation row, always in this order); the last-owner rule stays for personal projects only.
5. `ProjectOut` gets `organisation` (segment and name, or `null`); `GET /api/organisations/{segment}` lists its public projects (C9).
6. Record search: group `organisation` (projects of the user's organisations) between `readable` and `public` (WP-139 D3).
7. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A member creates project `conservationthesaurus` in `leiza`; its concepts get `…/conserfairy/leiza/conservationthesaurus/<notation>`,
  its records `…/leiza/<slug>/<notation>` (ADR-0031), and both parse back to (`leiza`, slug, local id).
- A non-member cannot create a project in `leiza` (403); no project slug `leiza` can be created.
- An organisation admin who is no project member has no rights in it; after the last member-owner leaves, the organisation admins are
  its owners; a plain member never gets a role this way.

## Tests required
`UriBuilder` and `parse` with and without segment (`slug/version/…` and `segment/slug/version/…` stay version IRIs); create/import
permission tests (member, admin, stranger, anonymous); fallback owners (leave, removal from the organisation, concurrent changes);
search group order; reserved names.

## Out of scope
UI and demo (WP-185); moving existing projects (not planned, C4); reuse into an organisation beyond the existing reuse import.

## Review focus
`parse` and permission checks for every URI and project path; fallback ownership only on the two events, never to members or other
organisations; lock order project → organisation everywhere.

## Decisions
None (C5 decided).

## Human steps
None.

## Result
- `Project.organisation` (FK, nullable, `PROTECT`, migration 0012); set only by `ProjectService.create`, never by `update`.
- `UriBuilder`: `conserfairy_namespace` = `BASE_URI + segment/ + slug/` for organisation projects (version IRIs and
  `ReleaseService.namespace` follow; the latter now reads the project, slug and organisation being fixed). `parse` returns
  `PlatformUri(segment, slug, local_id)`; three path segments only when the first is an organisation segment (one lookup per
  segment, cached per builder), else two; `PlatformUri.projects()` is the (slug **and** organisation) filter, `is_of(project)` the
  same check for one project.
- Readers of `parse`: `LinkBuilder._defining` and the reused-ontology import look up the defining project by (segment, slug), so
  `…/leiza/x/ID` never resolves to a personal `x`, nor `…/x/ID` to `x` in an organisation.
- Create: `ProjectCreate.organisation` and `organisation` on the vocabulary, ontology and profile imports (segment);
  `OrganisationPermissions.can_create_projects` (members and admins, not site admins); 404 `organisation.not_found`,
  403 `organisation.not_member` (new code, de + en).
- Fallback owners (`core/services/fallback_owners.py`, `FallbackOwners`): when an owner leaves an organisation project
  (`MembershipService.remove`) or an owner is removed from the organisation (`OrganisationMembershipService.remove`, which now locks
  the user's owned organisation projects before the organisation row) and no owner who is a member stays, the admins (not the one
  leaving) become owners; with no owner at all left, `member.last_owner`. Demoting the last member owner is refused (Q154 a).
  Lock order project → organisation in `remove` and `change_role`.
- `ProjectOut.organisation` (`{segment, name}` or null); `GET /api/organisations/{segment}` has `projects` (public only).
- Record search: group `organisation` (readable projects of the caller's organisations, not in `readable`) before `public`; UI
  label "In your organisations" added to the picker texts so the existing picker shows the group.
- Tests: `core/tests_organisation_projects.py` (new: URIs and parse, export and version IRI, create/import permissions, links,
  fallback owners incl. lock order); `tests_record_search.py` (organisation group; the five full-dict assertions of the group list
  got `"organisation": []`, the group list changed); `tests_platform_uris.py::test_parse_slug_and_local_id` now expects
  `(None, slug, id)` and uses the database (parse looks up segments).
- Open: Q154 (choices to confirm at review).

## Review
2026-11-22, batch reviewer (Claude Opus 5.5), diff `reviewed..e1cb49e` (`docs/review-checklist.md`).
- Checks 1–13 pass. Review focus: `parse` reads three segments only after an organisation segment; every reader
  (`LinkBuilder._defining`, the reused-ontology import) looks up by (segment, slug) via `PlatformUri.projects()`; `is_of` for the own
  project. Fallback ownership only in `MembershipService.remove` and `OrganisationMembershipService.remove`, only to admins of the
  project's own organisation (never members, never `leaving`); lock order project(s) → organisation in `remove`, `change_role`
  (`_ensure_other_owner`) and the organisation removal (tests with `second_waits`). Create/import permission tests for member,
  admin, stranger, anonymous.
- Seams looked at (`rg "parse\(|conserfairy_namespace|BASE_URI"`): `links.py`, `importers/ontology.py`, `releases.py::namespace`,
  `identifiers.py::version_uri`, `record_search.py`, frontend `use-reuse.ts`, `record-picker.tsx`, `use-records.ts` (all read the
  server's `effective_namespace`), **`uri_overlaps.py`**.
- Finding (fixed, 97fa247): `UriOverlapService._derived_slug` still derived namespaces as `BASE_URI + slug + "/"`: a file in an
  organisation project's namespace (`…/leiza/x/`) got no overlap warning, and `…/x/` was reported as the namespace of the
  organisation project `x`. Now `_derived` reads the segment like `parse` and matches (segment, slug); test
  `test_overlap_warnings_read_the_segment` fails on the old code.
- Open: Q154 (a)–(d), recommendation confirm (row updated).

Verdict: **pass**.
