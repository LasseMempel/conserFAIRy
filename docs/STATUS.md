# STATUS (2026-11-15)

Present tense, one page (≤ 950 words, `make next` checks): **where things live and which rules hold**, not how they work.
History goes to `CHANGELOG.md`. Update after every package; replace lines instead of appending clauses.

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (`core/api/`, operation ids = view names), allauth headless with ORCID
  (only login; `User.orcid`/`display_name` synced; ORCID record trimmed to iD + name, WP-108). PostgreSQL 17 only (`pg_trgm`, `django.contrib.postgres`).
- `core` layout: `models/`, `schemas/` (`fields.py` input types, `IRI_PATTERN`, `clean_text`: no controls/invisible `Cf`; `skos.py`,
  `owl.py`, `profiles.py`, `registry.py` = `PropertyRegistry`), `services/` (one class per domain; `errors.py` → HTTP status, `ServiceError.extra`/`field`,
  `code`/`params`, all coded: ADR-0027),
  `permissions.py` (`ProjectPermissions`, `SourcePermissions`). Private projects answer 404 to non-members; writes need session + CSRF.
- Projects (`ProjectService`, `MembershipService`): kinds vocabulary/ontology/profile/documentation; modes `new`/`frozen`/`continued`/`reused`
  (ADR-0020); namespace/URI owner-editable until the first release. Last owner cannot leave.
- Resources (`ResourceService`, `LinkBuilder`, `GraphService` = all graph traversal, recursive CTEs): `Resource`/`ResourceLink`; hierarchies
  kept acyclic; URIs: `services/identifiers.py`. Deprecation via `replaced_by`. Edit/deprecate send `updated_at` (409).
  Filters: `ResourceQuery`. Properties: `domain`/`range` lists, `inverseOf` stored once (`GraphService.inverse_of`).
  Headers (`ProjectHeaderService`): stored on `Project`, never a `Resource`; `…/scheme`, `…/header` send `revision`.
- Platform URIs (WP-096, ADR-0025 B1): `UriBuilder.platform_path`/`is_platform_uri`/`parse` (look-alikes normalised) guard input and
  imports: frozen/continued refuse kept platform URIs; reused ontology elements need a readable release of the defining project;
  refusals name no project. `LinkBuilder` resolves platform URIs to the defining project only (others: its latest release, Q82).
- Same foreign URIs in several projects (WP-072): `UriOverlapService` warns. `LinkBuilder.resolve_uri`: same project →
  connected readable projects → single public match. Deletes detach other projects' links; only own referrers block.
- Releases (`ReleaseService`): immutable snapshots; a release freezes slug and published resources; `frozen` refuses writes.
  Version IRIs (`UriBuilder.version_uri`): computed `…/<slug>/version/<v>` (platform), else `Release.version_iri`.
  `Project.imports` (may cycle): one release per imported project (file import: by version IRI, else latest; in the app:
  `OntologyReuseService`, `…/imports`, `builds_on` on create; read-only copies by full URI).
- Imports (`services/importers/`): `RdfReader` (safe parsing, size limit, no network), `SkosMapper`, `OwlMapper`, `ShaclProfileMapper`;
  `ProjectImportService` subclasses with dry run; strict per Q27 (fallbacks: ADR-0029 § 1). `POST /api/projects/import/{vocabulary,ontology,profile}`.
  Newer editions of frozen projects (WP-098): `EditionImportService` + `EditionWriter` (diff by local id; removed → deprecated).
- Profiles (`ProfileService`, `ProfileTree`, `ProfileSchemaBuilder`, `RecordValidator`, `exporters/shacl.py` round trip): JSON Schema +
  UI schema per profile; `PUT` needs `revision` (409 + `current`). Newer ontology release: `use_ontology_release`
  + `UpgradeCheck` (WP-099). Addable fields, release classes: `PropertyCandidates`. `POST …/profile` starts an empty form
  (WP-112; else 404 `profile.missing`).
  Documentation projects pin a profile release.
- Records (`RecordService`): `Resource` rows of documentation projects, validated against the **pinned release**; optimistic lock (409, `BaseVersion`);
  references `{ref}`/`{uri}`/`{identifier}`; re-pin revalidates or refuses, sets the new root class as `type`; `pin(dry_run)` reports
  fit (WP-100). Record writes and `pin` lock the `Project` row first (ADR-0024 A4).
  `ResourceService` refuses documentation projects. No `ResourceLink` rows for records (WP-042).
  Exports (`exporters/records.py`, `RecordExportService`): Turtle/JSON-LD, pyshacl report against the pinned shapes.
- Vocabulary sources (`services/sources/`): `VocabularySource` (an `internal` row per vocabulary project), `InternalAdapter`,
  `BindingChecker`; other projects see only concepts in the latest release (B4, Q81); `by_scheme` prefers published copies; a
  profile save stores `source` on ambiguous bindings. Remote adapters not built yet.
- Site admins: `manage.py make_site_admin <orcid> [--revoke]`. Seeds: `manage.py seed_*`, `make demo` (`seed_cidoc` first).
- Settings: `URL_PREFIX` → `FORCE_SCRIPT_NAME`, `STATIC_URL`, cookie paths; cookies `conserfairy_*`; placeholder
  `SECRET_KEY` refused whenever `DEBUG` is off; allauth spec route only in `DEBUG`.
- Limits (WP-080, `core/api/throttles.py`): uploads 10 MB; imports 30/h per user; anonymous exports 30/min;
  project-wide report, export cached after permission check; database cache; `NINJA_NUM_PROXIES`; pages ≤ 500 (`useAllResources` reads all).
- Unused: `pyoxigraph`.

## Frontend (`frontend/`)
- React 19, Vite 8, TS 6, shadcn/ui, Tailwind v4, React Router 7 (routes in `App.tsx`), TanStack Query 5.
- Path prefix (WP-105): Vite `base` from `URL_PREFIX` (build time); absolute paths outside the router via `lib/paths.ts`.
- API: generated clients `src/api/app/` (from committed `openapi/app.json`, `make api`, CI `make api-check`) and `src/api/allauth/`
  (`lib/auth-client.ts`); `lib/api-client.ts` adds CSRF; `fetch(` outside `src/api/` fails tests. Errors: `lib/api-errors.ts`,
  `problem-alert.tsx`.
- i18n: `i18next`, `src/i18n/{de,en}.json` (typed keys); ESLint rejects raw HTML and hardcoded UI text in `src/components/`.
- Editable copies keep their base version (ADR-0024): designer `{draft, revision}`, record editor and browser drafts `base`;
  form-less writes read the entry first (`useChangeResource`); record schemas per pinned version.
- UX (ADR-0023): words from `docs/design/ui-glossary.md`; `PageHeader` (one primary action), `TechnicalDetails`, `DownloadMenu`;
  tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Themes (WP-028/073): `src/themes/*.css` tokens per `VITE_THEME` build; light/dark/system; contrast test per theme × mode;
  `/privacy` from `<theme>/privacy.*.json`.
- Pages and routes: `/` project list, `/setup` wizard, `/p/:slug/<tab>` (`layouts/ProjectLayout.tsx`,
  `components/project/project-tabs.ts`). Component folders: `projects/`, `imports/` (`ImportFlow`: dry run, report, import),
  `resources/` + `vocabulary/` + `ontology/` (browsers, `RegistryForm`, `lib/table-view.ts`, `EditableCell`, move menu, `lib/move.ts`; class graph: React Flow (lazy), `lib/ontology-graph.ts`, editing: `use-graph-edit.ts`; building on: `BuildsOn`, `use-reuse.ts`), `members/`, `profile-editor/` (designer, `lib/profile-draft.ts`, `AddFieldDialog`, `StartForm` + `projects/FormBaseField`),
  `record-form/` (own renderer, ADR-0003; ajv), `records/` (list, editor, three-way merge `lib/record-merge.ts`, SHACL report),
  `vocabulary-picker/` (search, tree, manual URI, free text), `values/` (shared value display).
- Tests: vitest + RTL (`src/test/`); e2e Playwright (`frontend/e2e/`, `make e2e`, own CI job).

## Repo
- Hardening (WP-081): entrypoint runs `check --deploy` (ERROR stops production); CSP in `frontend/nginx.conf.template`
  (`'unsafe-eval'` until WP-109); `/admin/` only from the LEIZA VPN (Q3).
- Docker: `docker-compose.yml` (db, Gunicorn backend, nginx :8080; seeds at `/fixtures`), `docker-compose.dev.yml`.
- CI: `ci.yml` (`make test`; skipped for docs-only changes), `roadmap.yml` (`make next` check), `release.yml`
  (WP-106: tag `v*.*.*` → `ci.yml` → images `ghcr.io/lassemempel/conserfairy-{backend,web}`).
- Production (WP-106): `docker-compose.prod.yml`, `.env.production.example`, `docs/install.md § Production`.
- Fixtures: `fixtures/seeds/` (never edit; `docs/import-formats.md`), `fixtures/examples/`, `fixtures/csv/`.
- Namespaces: platform `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002); foreign seeds keep theirs.
- Docs: `docs/roadmap.md` (queue first), `docs/archive/`, `docs/backlog.md`; `make next` checks queue, questions, length.
- Audit 2026-11 (`docs/audit/2026-11/`): each finding is a roadmap row or an open question; read only cited sections.
  `core/tests_audit.py`, `src/test/audit.test.tsx`: one strict xfail / `it.fails` per open finding; a fix removes the marker.
