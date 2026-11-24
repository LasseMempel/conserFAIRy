# WP-204: My organisations in the sidebar, new project from the organisation page

Status: done

Tier: cheap   ·   Depends on: WP-184, WP-185   ·   Size: S (one commit series)

## Goal
The sidebar lists the organisations the caller belongs to ("My organisations", below "My projects"), each linking to its page
`/o/<segment>`. Members of an organisation start a project from its page: "New project" opens the same dialog as on the project
list, with "Belongs to" set to that organisation (Q155, human 2026-11-24).

## Read first
`frontend/src/components/app-sidebar.tsx`; `frontend/src/components/nav-projects.tsx` (pattern of the new group);
`frontend/src/hooks/use-organisations.ts` (`useMyOrganisations`); `frontend/src/components/organisations/organisation-view.tsx`;
`frontend/src/components/projects/create-project-dialog.tsx`; `frontend/src/hooks/use-create-project-form.ts`;
`frontend/src/components/projects/belongs-to-field.tsx`; `docs/adr/0023-plain-language-first.md` (one primary button per page).

## Seams
- `GET /api/organisations` is already read by "Belongs to" (`useMyOrganisations`, same query key): the sidebar shares the cache,
  no extra request; covered by the existing `create-project-dialog.test.tsx` and the new sidebar test.
- The project list page keeps its dialog unchanged (no preset): `create-project-dialog.test.tsx` stays green.
- No API change, no backend change.

## Tasks
1. `frontend/src/components/nav-organisations.tsx` (new): group "My organisations" from `useMyOrganisations()`, name via
   `LangText`, link `/o/<segment>`, active on the current organisation page; nothing rendered when the caller belongs to none or
   is anonymous; hidden when the sidebar is collapsed to icons (as `NavProjects`). All of them are shown (no cap; organisations are
   few, Q156 b).
2. `app-sidebar.tsx`: `NavOrganisations` below `NavProjects`.
3. `create-project-dialog.tsx` / `use-create-project-form.ts`: optional `organisation` (segment) that presets the draft's
   `organisation` when the dialog opens; "Belongs to" stays changeable. Without it the dialog behaves as today.
4. `organisation-view.tsx`: `PageHeader` action "New project" (the page's one primary button) when `data.role` is set (member
   or admin, ADR-0026 C6), opening the dialog with the organisation preset; nothing for others.
5. i18n de + en: `nav.myOrganisations`, the button reuses the existing "new project" text if one exists.
6. `docs/STATUS.md` (organisations line), `CHANGELOG.md`.

## Acceptance criteria
- A member of two organisations sees both under "My organisations"; a person without one sees no group.
- On an organisation page, a member sees "New project"; the dialog opens with that organisation under "Belongs to"; a visitor sees
  no button.
- The project list's "New project" still starts as "personal".

## Tests required
`nav-organisations.test.tsx` (listed, links, absent without memberships and when anonymous); `organisation-view.test.tsx`
(button for member and admin, not for a visitor; dialog preset); `create-project-dialog.test.tsx` (preset sent as `organisation`).
The organisation page's no-technical-text test keeps passing.

## Out of scope
Filtering project lists by organisation (WP-202). A separate user sidebar (human 2026-11-24: not now). Private projects on the
organisation page.

## Decisions
None open. Chosen at Prepare (cheap tier, veto welcome): all organisations listed without a cap; the preset stays changeable;
members and admins both get the button (both may create projects, ADR-0026 C6).

## Human steps
None.

## Result
Done 2026-11-24. `NavOrganisations` (new) below `NavProjects`; `CreateProjectDialog`/`useCreateProjectForm` take an optional
`organisation` that presets the draft each time the dialog opens; `OrganisationView` shows the dialog as the header action when
`data.role` is set. `useCreateProjectForm` was split first (draft state into `useProjectDraft`, size limit). No API, backend or
seed change. Tests: `nav-organisations.test.tsx` (new), `organisation-view.test.tsx`, `create-project-dialog.test.tsx` extended.
