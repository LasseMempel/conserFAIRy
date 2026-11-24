# WP-185: Projects in organisations (UI) and the demo organisation

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong   ·   Depends on: WP-102, WP-119, WP-184, WP-188   ·   Size: M (one commit series)

## Goal
The create dialog and the import flow offer "Belongs to" (personal or one of my organisations); project lists and headers name the
organisation; built-on URIs follow the backend; `make demo` creates an invented demo organisation that holds the example project
(split from WP-102).

## Read first
`docs/work-packages/WP-102-projects-in-organisations.md` § Tasks 3, 5; `frontend/src/components/projects/create-project-dialog.tsx`;
`frontend/src/hooks/use-reuse.ts`; `backend/core/management/commands/seed_demo.py`, `seed_example.py`;
`fixtures/examples/README.md`; `docs/demo.md`.

## Seams
- `use-reuse.ts` builds full URIs from `snapshot.project.namespace` / `effective_namespace`, which differ from
  `ReleaseService.namespace` for organisation projects: use the backend's URIs so both match → test with an organisation project as
  built-on source.
- The example project's record addresses change (`…/<segment>/kur-example/<notation>`); WP-188 changed the example file before
  → `seed_example` test.

## Tasks
1. Split `create-project-dialog.tsx` (134 lines) in a separate commit before adding the choice.
2. "Belongs to" select (only when the user has organisations) in the create dialog and the import flow; organisation name with a
   link to `/o/:segment` in project lists and the project header.
3. `use-reuse.ts`: URIs from the backend (task as in the old WP-102 task 6).
4. Demo (seed change, Q109): `seed_demo` creates the invented organisation (D1) without an admin; `seed_example` creates `kur-example`
   in it; `docs/demo.md` gets the preparation step `manage.py create_organisation --segment <s> --admin <your ORCID iD>` after the
   first sign-in and a step in part 2 choosing the organisation in "Belongs to".
5. i18n (de, en); tests: vitest for the choice (hidden without organisations), header link, reuse URIs; `seed_example` test.
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- After `make db-reset && make demo` the example project's records have `…/<segment>/kur-example/<notation>` addresses.
- A user without organisations sees the create dialog unchanged.

## Tests required
As task 5.

## Out of scope
Organisation page (WP-184).

## Decisions
- D1 The demo organisation is invented, like the example data: segment `werkstatt`, name "Restaurierungswerkstatt Beispielstadt
  (erfunden)" / "Conservation workshop Exampletown (invented)", no identifiers. Decided (human, 2026-11-20): yes.
- D2 The example project moves into it (its record addresses change); the frozen seeds stay personal projects. Decided (human,
  2026-11-20): yes.

## Human steps
After `make demo`, add yourself as organisation admin (demo preparation, task 4).

## Result
- Split first (own commit): the create dialog's state is `hooks/use-create-project-form.ts`, its checks `withTitle`/`hasTitle`/
  `isReady` in `lib/new-project.ts`, the button `SubmitButton`; the import flow got `VisibilityField` and `CheckResult`.
- `BelongsToField` (`components/projects/belongs-to-field.tsx`): a select "Belongs to" (personal, or the caller's organisations
  from `GET /api/organisations` with a `role`, `useMyOrganisations`); renders nothing without one. Draft field `organisation`
  ("" = personal) → `organisation` in the create body; `ImportRequest.organisation` → the three import bodies.
- `ProjectMeta` (project lists and header) ends with the organisation's name, a link to `/o/<segment>`.
- `use-reuse.ts`: no code change was needed after WP-102: the snapshot's namespace, else the server's `effective_namespace`
  (organisation-aware, equal to `ReleaseService.namespace` since slug, organisation and namespace are fixed once released); the
  comment says so and a test takes elements from an organisation's data model. A backend URI list per release would have been an
  API change (tier `+review`), so it was not added.
- Seeds (Q109): `seed_demo` creates `werkstatt` (D1, through `OrganisationService`, no admin) before `seed_example`;
  `fixtures/examples/kur-example.json` got `"organisation": "werkstatt"`; `seed_example` creates the project personal and sets
  `organisation` in the same transaction before any record (Q154 c; no permission or API change), and does nothing when the
  organisation is missing. `docs/demo.md` (preparation `create_organisation --segment werkstatt --admin`, step 9 "Belongs to"),
  `docs/install.md` and `fixtures/examples/README.md` follow.
- Tests: `create-project-dialog.test.tsx` (hidden without an organisation role; choice sent, no technical text),
  `import-flow.test.tsx` (organisation sent), `project-header.test.tsx` (linked name), `builds-on.test.tsx` (organisation data
  model), `core/tests_demo.py` (organisation, addresses `BASE_URI/werkstatt/kur-example/<notation>`, seed without organisation).
