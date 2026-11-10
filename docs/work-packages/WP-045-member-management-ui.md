# WP-045: Member management UI

Status: done

Tier: cheap   ·   Depends on: WP-020   ·   Size: S

## Goal
Owners manage the members of a project in the UI: list, add by ORCID iD, change role, remove. Everyone who can read the project sees the list.

## Read first
`docs/domain-model.md` § Roles and permissions; `backend/core/api/projects.py` (members endpoints, error cases incl. last owner);
`frontend/src/components/project/` (layout, tabs), `frontend/src/lib/roles.ts`, `frontend/src/lib/api-errors.ts`.

## Tasks
1. Tab `members` for every project kind (`project-tabs.ts`), route `/p/:slug/members`, page `ProjectMembersPage`.
2. `components/members/`: table (display name, ORCID iD as `ExternalLink` to orcid.org, role); owners get a role select and a remove button
   per row and an "Add member" dialog (ORCID iD with format check `0000-0000-0000-000X`, role select).
3. Server errors (unknown ORCID user, last owner, duplicate) at the input or in the alert (Q39 `field`); removing yourself asks for confirmation
   and returns to the project list if you lose access.
4. `hooks/use-members.ts` over the generated client; i18n de + en.

## Acceptance criteria
- Owner adds a user by ORCID iD, changes the role, removes them; non-owners see the list without controls.
- Demoting or removing the last owner shows the API's message; nothing changes.

## Tests required
Vitest: list render, owner vs non-owner controls, add with invalid ORCID format, last-owner error shown, self-removal confirmation.

## Out of scope
Backend changes, invitations by email, ownership transfer by admins (WP-055).

## Decisions (2026-11-10, Q40)
Tab `members` for every kind, visible to all readers; controls for owners only.

## Review
2026-11-10 · Claude Opus 5.5 (batch WP-046/024/025/045; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
No findings. Owner-only actions are hidden for others and enforced by the API (last-owner rule); ORCID iDs are checked with the
backend pattern before submit; `orcid.org` links go through `ExternalLink`; i18n de + en.

Verdict: **pass**.

## Human steps
None.
