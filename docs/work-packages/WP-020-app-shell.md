# WP-020: App shell, project pages, imports and three-file setup

Status: done

Tier: strong+review   ·   Depends on: WP-004, WP-010, WP-014, WP-015, WP-016   ·   Size: L

## Goal
A logged-in user sees their projects, creates a project, imports a vocabulary, an ontology or a profile (alone or as the three-file setup
SKOS → OWL → SHACL) with a dry-run report before committing, and opens a project page with tabs. Playwright runs the first e2e flow (upload).

## Read first
`docs/adr/0020-import-modes-and-namespaces.md` § Decision (three questions); `docs/domain-model.md` § Users and projects, § Roles and permissions;
`docs/adr/0018-*.md` § Decision; `frontend/README.md` (test conventions); `backend/core/schemas/imports.py`, `backend/core/schemas/projects.py`;
`frontend/src/App.tsx`, `src/layouts/AppLayout.tsx`, `src/components/app-sidebar.tsx`, `src/lib/api-client.ts`.

## Tasks
1. **Routes** (`src/App.tsx`): `/` → project list, `/p/:slug` → project page, tabs as child routes `/p/:slug/:tab` (default tab per kind).
   Unknown slug or 404 → "not found" page. Remove the dashboard placeholder page and the placeholder entries of `app-sidebar.tsx`.
2. **Project list** (`pages/ProjectListPage.tsx`, `components/projects/project-table.tsx`): kind filter (`?kind=`), title in the UI language
   with fallback, kind, mode, visibility, status, own role. Sidebar "Projects" shows the user's projects (same query). Anonymous users see public projects.
3. **Create project** dialog (`components/projects/create-project-dialog.tsx`): kind, slug (format check as in the backend), title de/en,
   visibility, optional own namespace. Mode is always `new`. Server errors (422/409) appear at the fields.
4. **Import dialog** (`components/imports/import-dialog.tsx`), one component for the three kinds: file, slug, visibility, then the ADR-0020
   questions — frozen or editable → (ontology only) continue or reuse → namespace (continued: detected value shown after the dry run, can be
   changed; reused: conserFAIRy default or own). Vocabularies and profiles offer frozen/continued only. Flow: **dry run → report → import**.
5. **Import report** (`components/imports/import-report.tsx`): one component for all kinds; known keys get i18n labels, lists show the
   listed items plus "… and N more" from the `_total` keys; unknown keys are shown with their raw key. Shown after the dry run and on the project
   overview (`Project.import_report`, add it to `ProjectOut` if missing).
6. **Three-file setup** (`components/imports/setup-wizard.tsx`): steps vocabularies (0..n files, one import each) → ontology → profile, each
   step uses the import dialog's form and report; a finished step shows the created project and can be skipped. Not transactional (one package
   upload is WP-029); the wizard says that earlier steps stay imported if a later step fails.
7. **Project page** (`pages/ProjectPage.tsx`, `layouts/ProjectLayout.tsx`): header (title, kind, mode, visibility, status, URI with copy),
   tabs per kind. In this package: **Overview** (description, namespace, license, languages, import report) and **Releases** (list, JSON
   download link) for all kinds; other tabs are added by WP-021/022/024. Edit and delete actions are shown by `role` only (no client-side rule copies).
8. **Shared display components** (`components/values/`): `LangText` (lang map → text in UI language, fallback to the first language, marked
   as fallback), `ExternalLink` (renders `href` only for `http:`/`https:` URIs, else plain text; `rel="noopener noreferrer"`), `CopyButton`.
   All later packages use these for user-supplied values.
9. **Playwright** (`frontend/e2e/`, `@playwright/test`, Chromium only): `manage.py e2e_session --orcid …` (management command, no HTTP route,
   refuses to run unless `DEBUG` or `E2E=1`) creates the user and prints a session cookie; Playwright sets it. First flow: three-file setup with
   the three seeds, then the project list shows three projects. `make e2e` runs it against the dev stack; CI runs it in a separate job.
10. i18n keys de + en for everything; `make api` after any backend schema change.

## Acceptance criteria
- Dry run of each seed shows its report, nothing is created; import then creates the project and opens its page.
- Three-file setup with the seeds succeeds in order; the profile step fails with the backend message if the ontology step was skipped and no ontology is there.
- A viewer of a project sees no edit/delete actions; anonymous users see public projects only and no create/import buttons.
- `ExternalLink` with `javascript:alert(1)` renders text, no anchor (unit test).
- `make e2e` passes locally; the CI e2e job passes.

## Tests required
Vitest: project list (filters, empty state), create dialog (validation, server error mapping), import dialog (mode question tree per kind,
dry run then import), import report (known/unknown keys, truncation), role-dependent actions, `LangText`, `ExternalLink`.
Backend: `e2e_session` refuses without `DEBUG`/`E2E`; permission tests only if an endpoint changes. Playwright: one flow.

## Out of scope
Vocabulary/ontology browsers (WP-021), profile editor (WP-022), records (WP-024), member management UI, project settings editing beyond
what exists in the API, documentation package upload (WP-029), theme (WP-028).

## Review focus
`e2e_session` cannot run in production and has no HTTP route; `ExternalLink` scheme check; no user text through `dangerouslySetInnerHTML`;
upload size error (413) shown, not swallowed; CSRF on every multipart request.

## Decisions (2026-11-10, Q37)
All proposals of the preparation accepted: tier `strong+review`; routes as in task 1; create dialog for all kinds; ADR-0020 question tree with
dry run first; wizard not transactional; `e2e_session` command (no HTTP route, `DEBUG` or `E2E=1` only); `make e2e` + separate CI job, not in
`make test`; new dependency `@playwright/test`; `import_report` added to `ProjectOut`; member management UI is WP-045.

## Human steps
None (Playwright downloads Chromium during `make setup`).

## Review
2026-11-10 · Claude Opus 5.5 (batch WP-020; diff since `reviewed`, incl. WP-021/023; `docs/review-checklist.md`) · `make test` green,
`make e2e` green locally (CI e2e job not checked from the review session).

1. **Fixed** — `frontend/src/components/projects/create-project-dialog.tsx:79`: a server field error that has no input of its own was
   dropped silently. `toProblem` keys fields by the last `loc` element, so a German title over 500 characters (`loc: [..., "title", "de"]`)
   became field `de`, which no input shows, and the alert was hidden because `fields` was not empty: the user saw nothing.
   `ImportFlow` had the same gap for fields other than slug/namespace (e.g. `visibility`): the alert showed only the generic text.
   New `withoutFields` (`frontend/src/lib/api-errors.ts`) moves unshown field errors into the details; both forms use it.
   Tests: `moves field errors a form does not show into the details`, `shows server field errors that have no input of their own`,
   `shows validation errors of fields without an input in the alert` (fail on the old code), plus `shows a generic alert for non-JSON errors`.
2. **Fixed** (Q39, decided by the human in the review session) — task 3 says 422/409 errors appear at the fields, but a taken slug answered
   409 with a plain `detail`, so it was shown in the alert. `ServiceError` now takes an optional `field`
   (`backend/core/services/errors.py`), the API adds it to the body (`core/api/__init__.py`), and `toProblem` puts the message at that
   field. Set for taken/frozen slugs (`ProjectService`, importers) and namespace errors (`_namespace`, minted-URI conflict); conflicts
   that are not about one input (released project delete) stay alerts. Tests: `test_duplicate_slug_returns_409` (body), import
   `test_taken_slug`/`test_invalid_namespace` (field), `test_released_project_cannot_be_deleted` (no field), vitest Q39 cases in
   `api-errors.test.ts`, `create-project-dialog.test.tsx`, `import-flow.test.tsx`.
3. Note (no change) — `e2e_session`: management command only (no route), refuses when `IS_PRODUCTION`, and outside `DEBUG` without
   `E2E=1`; all three cases tested. `global-setup.ts` passes arguments with `execFileSync` (no shell).
4. Note (no change) — `ExternalLink`/`safeHttpUrl` parse with `URL` and allow only `http:`/`https:` (unit test with `javascript:`); the import
   report uses the same check for URI-like values. No `dangerouslySetInnerHTML` or new `fetch(` in the diff.
5. Note (no change) — CSRF: the generated clients add `X-CSRFToken` to every unsafe request, multipart imports included. A 413 from the
   backend (`TooLarge`) shows its message; a 413 from a proxy (HTML body) shows the generic error, never the raw body.
6. Note (no change) — `import_report` is in `ProjectDetailOut` only and is visible to anyone who can view the project; it holds counts,
   URIs and locations from the imported file, which that viewer can read anyway.
7. Note (no change) — scope: the unused npm package `cn` (a stray CLI, not the `cn()` helper) was removed from `package.json` without a
   mention in the summary; harmless.

Verdict: **pass** (findings 1 and 2 fixed in this review).

