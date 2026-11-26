# WP-211: Owner of a project in the project data, shown wherever data models are listed

Status: done   <!-- ready set by the human 2026-11-26 ("If everything is decided set ready") -->

Tier: cheap+review   ·   Depends on: WP-159 (done)   ·   Size: S (one commit series)
<!-- +review: changes `ProjectOut` (every project endpoint, `core/api/projects.py`). -->

## Goal
Two personal copies of one data model with the same title and version can be told apart: `ProjectOut` names the owner, and the
"Based on" model list and the release picker show it next to the title (Q163).

## Read first
`docs/archive/decided-questions.md` row Q163; `backend/core/api/projects.py` (`project_out`, `list_projects`);
`backend/core/schemas/projects.py` (`ProjectOut`, `ProjectOrganisation`); `backend/users/models.py` (`User.display_name`);
`frontend/src/hooks/use-based-on.ts`; `frontend/src/components/projects/release-picker.tsx`.

## Seams
- Every endpoint answering `ProjectOut` or a subclass (list, detail, create, update, write responses): the field is computed in
  `project_out` only; `core/tests_projects.py`.
- The project list loads the owners in one query (prefetch), not one per project; a test asserts the query count does not grow
  with the number of projects.
- Generated client and `openapi/app.json` (`make api-check`); frontend fixtures (`projectFixture`) get the new field.
- Permissions sweep (`core/tests_permissions_sweep.py`) stays green; who may read a project is unchanged.

## Tasks
1. `ProjectOut.owners: list[{name, orcid}]` (D1, D2): every owner of a personal project, earliest first, without empty names;
   `[]` for an organisation project (the organisation is named already).
2. `project_out` fills it; `list_projects` prefetches owner memberships with their users.
3. Frontend: "Based on" model list (`use-based-on.ts` and its renderer) and the release picker show the owner in muted text after the
   title where there is no organisation (D3): "Anna M., Ben K. +2" beyond two, each name with the ORCID icon linked to its record, the full iD on
   hover (`lib/orcid.ts`; ADR-0023 as amended, glossary "ORCID iD of a person"); i18n de + en for any new wording.
3a. Privacy notice (`components/privacy/privacy-text.tsx`, de + en): owners of public projects are shown to everyone with their
   name and a link to their ORCID record.
4. Tests (Tests required); `docs/STATUS.md` (Projects line), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- Two personal data models titled alike by different owners show different names in "Based on" and in the release picker.
- An organisation's model shows the organisation, no person.
- Anonymous readers of a public personal project see the owner's display name (D2).

## Tests required
pytest: owners of a personal project (two, earliest first), `[]` for an organisation project, an empty display name left out;
list query count independent of the number of projects; the field on the public list for an anonymous caller (allowed) and a
private project still 404 for a non-member (denied). vitest: "Based on" and the release picker show the owners of two same-titled
models, "+N" beyond two; the privacy text names the shown owners.

## Out of scope
The projects overview page and project header (D3). Member lists. Changing who may see members (organisation page rule stays).

## Review focus
That only owners are named (no editors or viewers), only on projects the caller may read; no N+1 on the list.

## Decisions
- D1 **Which person when a project has several owners.** **Decided 2026-11-26 (human): all owners** ("A, B +N"); swapped for the
  creators metadata (`docs/domain-model.md` `Project.metadata`) once that is built.
- D2 **Who sees the name.** **Decided 2026-11-26 (human): everyone who may read the project**, with a link to the ORCID record; the
  privacy notice says so (task 3a); organisation projects show no person. The iD is shown as the ORCID icon with link (Q178 a); picking people by ORCID is WP-220.
- D3 **Where it appears.** (a) only where data models are picked: "Based on" model list and release picker (roadmap row);
  (b) also the projects overview cards. **Decided 2026-11-26 (human): (a).**

## Human steps
None.

## Result
- `ProjectOut.owners: list[ProjectOwner{name, orcid}]`, filled by `ProjectService.owners` in `project_out`; `ProjectService.list`
  prefetches owner memberships (`to_attr="owner_memberships"`), so owners add no query per project. Names are `User.display_name`
  only (no username fallback), blank ones left out.
- UI: options inside a select cannot hold links, so the option text names the owners (muted in the release picker, after "·" in
  the Based on model select, like the organisation), and the ORCID icon links appear in the owner line under the chosen model.
- New parts: `components/values/orcid-link.tsx`, `components/projects/project-owners.tsx`, `hooks/use-owner-summary.ts`.
- Privacy text lives in `src/themes/nfdi4objects/privacy.{de,en}.json` (the neutral theme has none), not in `privacy-text.tsx`.
- Not changed (pre-existing): `ProjectPermissions` still reads the caller's own membership once per listed project for signed-in
  callers; the owners query count test uses an anonymous caller.

## Review
2026-11-26, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`.
- Checks 1–13: pass. No new endpoint; `owners` is read only with the project, so its visibility is the project's (anonymous for
  public, 404 for private, tested); names stripped, empty ones left out; the ORCID link is built from a validated iD
  (`isValidOrcid`, `orcidUrl`, ADR-0018); privacy notice updated in de + en; one list query (count test).
- Seams looked at (check 11): `project_out` / `ProjectService.list` (prefetch), detail path (one extra query per project),
  frontend readers of `ProjectOut.owners` (`release-picker.tsx`, `based-on-parts.tsx`, `use-based-on.ts`, `use-based-on-dialog.ts`).
- F1: `ProjectOwners` keyed each name by ORCID iD + name, so two owners with the same name and no iD clashed. **Fixed:** keyed by
  position + name. Test: `project-owners.test.tsx` (fails on the old key).
- Verdict: **pass**.

