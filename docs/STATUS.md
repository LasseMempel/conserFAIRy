# STATUS (2026-11-12)

Present tense, one page max (~900 words): **where things live and which rules hold**, not how they work — read the code for that.
History goes to `CHANGELOG.md`. Update after every work package; replace lines instead of appending clauses.

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (`core/api/`, operation ids = view names for the generated client), allauth headless with ORCID
  (only login route; `users.User` with `orcid`/`display_name` synced at login). PostgreSQL 17 only (`pg_trgm`, `django.contrib.postgres`).
- `core` layout: `models/`, `schemas/` (`fields.py` shared input types incl. `IRI_PATTERN`; `skos.py`, `owl.py`, `profiles.py`,
  `registry.py` = `PropertyRegistry`), `services/` (one class per domain; `errors.py` → HTTP status, `ServiceError.extra`/`field`),
  `permissions.py` (`ProjectPermissions`, `SourcePermissions`). Private projects answer 404 to non-members; writes need session + CSRF.
- Projects (`ProjectService`, `MembershipService`): kinds vocabulary/ontology/profile/documentation; modes `new`/`frozen`/`continued`/`reused`
  (ADR-0020); namespace/URI owner-editable until the first release. Last owner cannot leave.
- Resources (`ResourceService`, `LinkBuilder`, `GraphService` = all graph traversal, recursive CTEs): `Resource`/`ResourceLink`; hierarchies
  kept acyclic; URIs computed per resource (`services/identifiers.py`: `NotationGenerator`, `UriBuilder`, `BASE_URI`). Deprecation via
  `replaced_by`. Concept scheme = `ConceptScheme` (`services/schemes.py`), never a `Resource`.
- Platform URIs (WP-096, ADR-0025 B1): `UriBuilder.platform_path`/`is_platform_uri`/`parse` (look-alikes normalised: scheme,
  host case, default ports, percent-encoding, dot segments) guard input (`_not_platform_uri`) and imports: frozen/continued refuse kept
  platform URIs; reused ontology elements under `BASE_URI` need a readable release of the defining project (added to `imports`);
  refusals name no project. `LinkBuilder` resolves platform URIs to the defining project only.
- Same foreign URIs in several projects (WP-072): `UriOverlapService` warns (readable projects only; import report `warnings`, never stored in
  `import_report`; `ProjectWriteOut.warnings` on create/update). `LinkBuilder.resolve_uri`: same project → connected projects the writer
  can read (`ProjectConnections`) → single public match. Deletes detach links from other projects (`target` empty, `target_uri` kept);
  only same-project referrers block. Seeds also skip a file whose project URI an ownerless project already holds.
- Releases (`ReleaseService`): immutable snapshots; a release freezes slug and published resources; `frozen` projects refuse writes.
  Version IRIs (`UriBuilder.version_uri`): computed `…/<slug>/version/<v>` for platform projects, the file's `owl:versionIRI`
  (`Release.version_iri`) for foreign ones. `Project.imports` names releases (one per imported project); `owl:imports` resolve by
  version IRI, else to the latest release; project detail shows `version_iri` and the readable `imports`.
- Imports (`services/importers/`): `RdfReader` (safe parsing, size limit, no network), `SkosMapper`, `OwlMapper`, `ShaclProfileMapper`;
  `ProjectImportService` subclasses with dry run; strict per Q27. `POST /api/projects/import/{vocabulary,ontology,profile}`.
  Newer editions of frozen vocabularies/ontologies (WP-098): `EditionImportService` + `EditionWriter` (diff by local id; removed →
  deprecated, returning → active), `POST /api/projects/{slug}/import/edition` (owner), new release via `create_base`.
- Profiles (`ProfileService`, `ProfileTree`, `ProfileSchemaBuilder`, `RecordValidator`, `exporters/shacl.py` round trip): JSON Schema +
  UI schema per profile; `PUT` needs `revision` (409 + `current`). Moving to a newer ontology release: `use_ontology_release`
  with `UpgradeCheck` (`services/upgrades.py`; missing blocks, deprecated warns; WP-099). Snapshots are compared by URI only
  (`ReleaseService.resources_by_uri`, Q80). Documentation projects pin a profile release.
- Records (`RecordService`): `Resource` rows of documentation projects, validated against the **pinned release**; optimistic lock (409);
  references `{ref}`/`{uri}`/`{identifier}`; re-pin revalidates or refuses and sets the new root class as `type`; `pin(dry_run)` reports which records fit
  (`RecordFit`: keys the new release lacks, by old field label; newly mandatory fields only warn; WP-100). Record writes and
  `pin` lock the `Project` row first and read the pin from it (ADR-0024 A4; lock order project → record). `ResourceService` refuses
  writes to documentation projects (404). No `ResourceLink` rows for records yet (WP-042).
  Exports (`exporters/records.py`, `RecordExportService`): Turtle/JSON-LD, pyshacl report against the pinned shapes.
- Vocabulary sources (`services/sources/`): `VocabularySource` (an `internal` row per vocabulary project), `InternalAdapter`,
  `BindingChecker`; `InternalAdapter` offers the current vocabulary limited to concepts in its latest release (ADR-0025 B4; snapshot
  unnested in PostgreSQL), so other projects never see unreleased concepts; `SourceOut.published`, `by_scheme` prefers published copies; `/api/sources/…`; a profile save stores `source` on bindings whose scheme several usable sources share. Remote adapters
  not built yet.
- Site admins: `manage.py make_site_admin <orcid> [--revoke]` (WP-107; never the last superuser).
- Seeds and demo: `manage.py seed_vocabulary|seed_ontology|seed_profile|seed_demo` (`core/management/seed.py`), `make demo`, `docs/demo.md`.
- Settings: `URL_PREFIX` → `FORCE_SCRIPT_NAME`, `STATIC_URL`, cookie paths; cookies `conserfairy_{sessionid,csrftoken}` (WP-105);
  placeholder `SECRET_KEY` refused whenever `DEBUG` is off; allauth spec route only in `DEBUG` (WP-081).
- Raw SQL only in `GraphService` and pg_trgm search helpers. Unused dependency: `pyoxigraph`.

## Frontend (`frontend/`)
- React 19, Vite 8, TS 6, shadcn/ui, Tailwind v4, React Router 7 (data router in `main.tsx`, `<Routes>` in `App.tsx`), TanStack Query 5.
- Path prefix (WP-105): Vite `base` from `URL_PREFIX` (build time); absolute paths outside the router via `lib/paths.ts`.
- API: generated clients `src/api/app/` (from committed `openapi/app.json`, `make api`, CI `make api-check`) and `src/api/allauth/`
  (wrapped by `lib/auth-client.ts`); `lib/api-client.ts` adds CSRF; `fetch(` outside `src/api/` fails the tests. Errors: `lib/api-errors.ts`
  + `components/problem-alert.tsx`. Data hooks in `hooks/use-*.ts`.
- i18n: `i18next`, `src/i18n/{de,en}.json` (typed keys); ESLint rejects raw HTML and hardcoded UI text in `src/components/`.
- Editable copies keep their base version in the same state (ADR-0024): designer `{draft, revision}`, record editor `base`, browser
  drafts `base`; record schemas are keyed by the pinned version.
- UX (ADR-0023): words from `docs/design/ui-glossary.md`; `PageHeader` (one primary action), `TechnicalDetails`, `DownloadMenu`;
  tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Themes (WP-028/073): `src/themes/*.css` tokens, chosen at build time by `VITE_THEME`; light/dark/system (`mode-toggle.tsx`);
  `site-header.tsx`, `app-footer.tsx`, `branding.tsx`; contrast test over every theme × mode.
- Pages and routes: `/` project list, `/setup` wizard, `/p/:slug/<tab>` (`layouts/ProjectLayout.tsx`, tabs in
  `components/project/project-tabs.ts`). Component folders: `projects/`, `imports/` (`ImportFlow`: dry run → report → import),
  `resources/` + `vocabulary/` + `ontology/` (read-only browsers), `members/`, `profile-editor/` (form designer, `lib/profile-draft.ts`),
  `record-form/` (own renderer, ADR-0003; ajv), `records/` (list, editor, three-way merge `lib/record-merge.ts` with units from the
  structure schema, drafts with their base version restored by merge, SHACL report),
  `vocabulary-picker/` (search, tree, manual URI, free text), `values/` (shared value display).
- Tests: vitest + RTL (`src/test/`, conventions in `frontend/README.md`); e2e Playwright in `frontend/e2e/` via `make e2e` on its own
  database (`manage.py e2e_database`, `e2e_session`; refuse in production), separate CI job.

## Repo
- Hardening (WP-081): entrypoint runs `check --deploy` (ERROR stops production); CSP in `frontend/nginx.conf.template`
  (`'unsafe-eval'` until WP-109); `/admin/` limited to the LEIZA VPN at the Apache (Q3).
- Docker: `docker-compose.yml` (db, Gunicorn backend, nginx :8080; backend image from the repo root incl. seeds at `/fixtures`),
  `docker-compose.dev.yml`; make targets `db`, `db-reset`, `up`, `down`, `logs`, `backup`, `restore`, `api`, `api-check`, `demo`,
  `e2e`, `next`.
- CI: `ci.yml` (`make test`, PostgreSQL service; skipped for docs-only changes), `roadmap.yml` (`make next` check), `release.yml`
  (WP-106: tag `v*.*.*` → `ci.yml` → images `ghcr.io/lassemempel/conserfairy-{backend,web}`).
- Production (WP-106): `docker-compose.prod.yml` + `.env.production.example`, `docs/install.md § Production`.
- Fixtures: `fixtures/seeds/` (never edit; follow `docs/import-formats.md`), `fixtures/examples/kur-example.json`, `fixtures/csv/`.
- Namespaces: platform `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002); foreign seeds keep theirs and are never re-minted.
- Docs: decided questions and finished roadmap phases live in `docs/archive/` (not read by default).
- Audit 2026-11 (`docs/audit/2026-11/`): every finding is a roadmap row (§ Audit 2026-11 follow-ups, WP-072, 074–094) or an open question
  (Q53–Q59); read only the audit sections a package cites. `core/tests_audit.py` and `src/test/audit.test.tsx` hold one strict
  xfail / `it.fails` per open finding: a fix removes the marker, never the test.
