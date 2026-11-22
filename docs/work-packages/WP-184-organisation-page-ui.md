# WP-184: Organisation page and members (UI)

Status: done

Tier: strong   ·   Depends on: WP-101   ·   Size: M (one commit series)

## Goal
Everyone sees an organisation's page (name, identifiers as links, public projects); its admins manage members there, with the same
member components as projects (split from WP-101).

## Read first
`docs/work-packages/WP-101-organisations-and-memberships.md` § Tasks 4; `docs/design/ui-glossary.md`; `frontend/src/App.tsx`;
`frontend/src/components/members/project-members.tsx`, `member-table.tsx`, `add-member-dialog.tsx`; `frontend/src/lib/urls.ts`
(`safeHttpUrl`, read only).

## Seams
- `components/members/` is used by project settings: parameterise it (list/add/change/remove callbacks, role options), never copy →
  existing `members.test.tsx` stays green.
- Identifier links are user-supplied IRIs: rendered only through `safeHttpUrl` → test with a `javascript:` value.

## Tasks
1. Split `member-table.tsx` (142 lines) in a separate commit if adding to it would pass 120 lines per component.
2. Members components take their data and mutations as props (project and organisation wrappers); roles from the caller
   (`admin`/`member` for organisations).
3. Route `/o/:segment` (D1): `OrganisationPage` with `PageHeader` (name), identifiers as external links, public projects (empty
   until WP-102 fills them), members section for admins.
4. i18n (de, en) for every new string; plain words (ADR-0023): "Organisation", "Members", "Administrator".
5. Tests: vitest for the page (no technical text on tier 1, members section only for admins, `javascript:` identifier not a link).
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- An anonymous visitor opens `/o/<segment>` and sees name and identifiers; an admin sees and changes the members.
- Project members still work unchanged.

## Tests required
As task 5; `members.test.tsx` green.

## Out of scope
A list of all organisations in the navigation (D2); creating organisations in the UI (C7: command only).

## Decisions
- D1 Route `/o/:segment` next to `/p/:slug`. Decided (human, 2026-11-20): yes.
- D2 No "Organisations" entry in the sidebar yet; the page is reached from a project's "Belongs to" (WP-185) and the user menu
  ("My organisations"). Decided (human, 2026-11-20): yes.

## Human steps
None.

## Result
- Task 1: `RemoveMemberButton` split into its own file first (no behaviour change; both parts were under 120 lines).
- `components/members/` is generic over the role (`member-types.ts`: `MemberRow`, `MemberMutations`, `MemberScope` = roles,
  default role, text set `members.scopes.project|organisation`; `RoleName` = keys of `roles.*`). `MemberSection` (list, add,
  change, remove) is fed by `ProjectMembers` (`PROJECT_SCOPE`, leaving a private project goes to `/`) and `OrganisationMembers`
  (`ORGANISATION_SCOPE`: `admin`/`member`, new members `member`). Hooks: `hooks/use-organisations.ts` (detail with 404 → null,
  members fetched only for admins, mutations refetch members and the organisation).
- `/o/:segment` → `OrganisationPage` → `OrganisationView`: `PageHeader` (name, meta "Organisation"), "Listed elsewhere"
  (identifiers as `ExternalLink`, i.e. only through `safeHttpUrl`; link text = host without `www.`, `lib/organisations.ts`),
  "Public projects" (title link, kind; empty text), members for admins only; platform address and full identifiers in
  `TechnicalDetails`. Unknown segment → not-found page.
- i18n (de, en): `organisations.*`, `roles.admin` / `roles.member`; the project-only remove texts moved to `members.scopes.project`.
- Tests: `components/organisations/organisation-view.test.tsx` (anonymous view without technical text, `javascript:` identifier as
  text, empty projects, 404, members hidden from plain members, admin adds and removes); `members.test.tsx` unchanged and green.
- Not done here: the user-menu entry "My organisations" named in D2 is in no task of this package or WP-185 (Q155).
