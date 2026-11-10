# STATUS (2026-11-10)

Present tense, one page max. History goes to `CHANGELOG.md`. Update after every work package.

## Backend (`backend/`)
- Django 6, django-ninja (`/api/`), allauth headless with ORCID (`/_allauth/`, `/accounts/`).
- `core` layout: `models/` (`Project`, `Membership`), `schemas/` (`fields.py` shared input types, `projects.py`), `services/` (`ProjectService`,
  `MembershipService`, `UserDirectory`, `errors.py` → HTTP status in `api/__init__.py`), `permissions.py` (`ProjectPermissions`), `api/` (routers).
- Resources: `Resource`/`ResourceLink` models; `schemas/skos.py` (`Concept`), `schemas/registry.py` (`PropertyRegistry`, CURIE helpers),
  `services/resources.py` (`ResourceService` incl. `bulk_create`), `services/links.py` (`LinkBuilder`), `services/graph.py` (`GraphService`).
  Native internal links keep `target_uri` empty (URI derived, ADR-0015). Identifiers: `services/identifiers.py` (`NotationGenerator`,
  `UriBuilder`, setting `BASE_URI`): API creates mint notations in every mode; importers may keep full-URI local ids. URIs per resource
  (absolute `local_id` as is, else `Project.namespace` or `BASE_URI + slug + "/"`); responses carry a computed `uri`.
- Projects: `origin` = mode `new`/`frozen`/`continued`/`reused` (ADR-0020), optional stored `namespace`/`uri` (owner, until the first
  release; namespace locked once minted resources exist), `effective_namespace`/`effective_uri` in `ProjectOut`;
  `member` = the caller holds a membership (site-admin rights and public access do not count; the sidebar's "My projects").
- Concept scheme: `ConceptScheme` model in `schemas/skos.py` (registry type, project-level, never a `Resource`), `services/schemes.py`
  (`ConceptSchemeService`: get/update, `in_scheme`, `top_concepts`), `GET/PUT /api/projects/{slug}/scheme` (vocabularies; PUT owner, not frozen).
- Deprecation: `Resource.replaced_by` = `{"ref"}`|`{"uri"}`, mirrored as `dcterms:isReplacedBy` link (delete of a replacement → 409).
- Releases: `Release` model (immutable `save`), `services/releases.py` (`ReleaseService`: `create`, `create_base` for importers, `snapshot`
  sorted by `local_id`, `contains`); `GET/POST /api/projects/{slug}/releases`, `GET …/releases/{version}` (JSON download, sorted keys).
  A release sets `status=released` (slug fixed, project not deletable); published resources can only be deprecated; `frozen` projects refuse
  resource writes and further releases (409; importers use `bulk_create` + `create_base`).
- Imports: `services/importers/` — `RdfReader` (Turtle/JSON-LD/RDF-XML from bytes, `UPLOAD_MAX_BYTES` → 413, remote JSON-LD contexts
  rejected, expat pre-pass against entity bombs, no network), `RdfMapper` base (`mapping.py`: registry-driven values, deprecations, header,
  version, namespace, license; `MappedImport`) with `SkosMapper` (one scheme, narrower → broader) and `OwlMapper` (one `owl:Ontology`;
  OWL + RDFS classes/properties; domain/range optional; ignored axioms counted by kind; `owl:imports` listed, never fetched), all strict per Q27.
  `ProjectImportService` base (`base.py`: project + resources + base release except `reused`; dry run rolls back) with `VocabularyImportService`
  (frozen/continued) and `OntologyImportService` (frozen/continued/reused; `owl:imports` resolved to visible ontology projects → `Project.imports`).
  `POST /api/projects/import/vocabulary|ontology` (multipart, logged-in users); `manage.py seed_vocabulary` (seed thesaurus: 1024 concepts, ~1 s)
  and `seed_ontology` (KuR: 30 classes, 41 properties), shared `core/management/seed.py`. Spike: `docs/spikes/wp-011.md`.
- Ontology: `schemas/owl.py` (`OwlClass`, `OwlProperty` for object/datatype properties, `OntologyHeader` stored on the project). Registry types
  declare their hierarchy field (`broader`, `subClassOf`, `subPropertyOf`); `ResourceService` keeps each acyclic. `reused` projects: imported
  elements (full-URI local ids) are read-only, never deprecated, always removable. `GraphService.ancestors(…, external=True)` includes external URIs.
- API (`core/api/__init__.py`, operation ids = view function names for the generated client): `GET /api/health`; `/api/registry/{type}`; `/api/projects/{slug}/resources` (list `?type&parent&q`, paginated; `/tree` with ETag;
  `/tree?type=` for any type with a hierarchy (concepts, classes, properties; nodes carry `status`, one row per parent);
  `/item?local_id=` get/put/delete; `/item/deprecate` with `replaced_by` reference); `/{slug}/scheme`; `/api/projects` (list `?kind=`, create, detail, update, delete) and `/api/projects/{slug}/members[/{orcid}]`.
  Writes need a session + CSRF; private projects answer 404 to non-members.
- Profiles: `Profile` model (options `{value, label}` via `ProfileOption`, `field_options` reads old snapshots) (one-to-one with a `profile` project: ontology release, root class, `fields`, `groups`, `derived_from`) and
  `Project.pinned_profile_release`; `schemas/profiles.py` (`PathStep {property, inverse, class}`, `ProfileField` with `repeat_at`, `Binding`
  with optional `source`, `ProfileContent` checks); `services/profiles.py` (`ProfileService`: create, update (not frozen), derive, pin);
  release snapshots of profile projects carry `profile`. `importers/shacl.py` (`ShaclProfileMapper`: walk from `cfy:rootShape`, sections,
  intermediate/qualified/inverse steps, section cap 10 and cycle guard, unsupported constructs with location) + `importers/profile.py`
  (ontology must be visible, else 422; reports properties outside the ontology and bindings without a source). API `GET/PUT
  /api/projects/{slug}/profile`, `POST …/profile/derive`, `PUT …/profile/pin`; PUT needs the `revision` from GET (409 with `current` when stale, WP-022), `ProfileOut.widgets`
  = widgets per value kind (`WIDGETS_BY_KIND`, `widget_problem` also used by the importer's fallback), `POST /api/projects/import/profile`; `manage.py seed_profile`
  (KuR `0.3`: 150 fields, 29 sections, 4 groups, 4 bindings; 61 mandatory, 29 conditional, 35 recommended, 25 optional;
  4 yes/no fields, 7 choice fields with labelled options; input types from `fixtures/build/conceptsData.csv`, WP-069). Bindings without `source` resolve by scheme URI (`VocabularySourceService.by_scheme`).
- Profile artifacts: `services/profile_tree.py` (`ProfileTree`: paths → record keys and nesting, shared by all three), `profile_schema.py`
  (`ProfileSchemaBuilder`: structure/conformance JSON Schema 2020-12 with the ADR-0021 concept variants, rjsf-style UI schema),
  `record_validation.py` (`RecordValidator`: structure errors → 422, issues for missing fields, free text, unverified URIs, bindings,
  date format, options), `exporters/shacl.py` (`ShaclProfileWriter`, exact round trip with the importer). API `GET …/profile/schema?kind=`
  and `GET …/profile/shapes.ttl` (ETag by revision). Dependencies: `jsonschema`; `pyshacl` (runtime since WP-025).
- Records (WP-024): `Resource` rows of documentation projects (`type` = root class, UUID `local_id`, nested `data`, stored `issues`);
  `services/records.py` (`RecordService`: validation against the **pinned release** snapshot, optimistic lock with 409 + `current`, delete
  until released, `revalidate` on pin: structure errors refuse the pin, issues recomputed; label field rule; identifier suggestions over
  `{identifier}` reference values with pg_trgm `similarity`). References accept `{ref}`, `{uri}` or `{identifier}` (info issue). Concept/reference IRIs must match `IRI_PATTERN` (`schemas/fields.py`,
  JSON Schema `pattern`, so form and API agree; else 422), `uri` fields get a `value.format` warning (WP-070); schema ETags carry `SCHEMA_VERSION`.
  API `GET/POST /api/projects/{slug}/records` (`?issues=&type=`), `GET/PUT/DELETE …/records/{id}`, `…/records/schema?kind=` (ETag by
  release), `…/records/identifiers?class=&q=`; `ProjectDetailOut.pinned_profile`; `ServiceError.extra` adds keys to error bodies.
  No `ResourceLink` rows for records yet (WP-042). `core/tests_record_fixture.py` keeps the frontend form fixture equal to generator output.
- Record export (WP-025): `exporters/records.py` (`RecordRdfWriter` walks `ProfileTree`: typed blank nodes for sections/steps, inverse
  steps, concept IRIs with labels, free text as typed blank node, CRM appellations/identifiers, header with `dcterms:conformsTo`),
  `record_export.py` (`RecordExportService`: one record, all records, a release snapshot; `shacl` with pyshacl against the pinned release's
  shapes — only the root shape keeps `sh:targetClass` — results mapped to record + JSON pointer). `ShaclProfileWriter` also writes a
  release snapshot (`ProfileSource.of_release`). Documentation release snapshots carry `pinned_profile`. API (`api/exports.py`):
  `…/records/{id}/export`, `…/export`, `…/releases/{version}/export` (`?format=ttl|jsonld`), `…/records/{id}/shacl`, `…/shacl` (JSON or
  `?format=ttl`). `pyshacl` is a runtime dependency.
- Vocabulary sources: `VocabularySource` model (`internal` row per vocabulary project, created by `ProjectService.create`; data migration for
  existing ones), `services/sources/` — `VocabularyAdapter` + `ConceptRef` (`base.py`), `InternalAdapter` (GraphService tree/path, search by
  substring or pg_trgm word similarity on lowercase `prefLabel`/`altLabel`, GIN indexes; deprecated concepts not offered), `VocabularySourceService`,
  `BindingChecker` (value outside the binding → warning; wired into the record validator by WP-017). Visibility in `SourcePermissions` (Q29).
  `GET /api/sources`, `/api/sources/{id}/search|roots|children|ancestors|concept`. `django.contrib.postgres` installed.
- Demo (WP-026): `manage.py seed_demo` (the three seeds as `conservation-thesaurus`, `kur-data-model`, `kur-form` + `seed_example`:
  public example project `kur-example` from `fixtures/examples/kur-example.json`, invented, validated through `RecordService`),
  setting `FIXTURES_DIR` (stack: `fixtures/` mounted read-only at `/fixtures`); `make demo [STACK=1]`; `docs/install.md`, `docs/demo.md`.
- Users: `users.User` (`AUTH_USER_MODEL`) with `orcid` (unique, checked format) and `display_name`, kept in sync at every ORCID login by
  `users.adapters.OrcidSocialAccountAdapter`; `UserDirectory` reads them. ORCID is the only login route (Q22).
- Database: PostgreSQL 17 only (`DATABASE_URL`; local via `make db`). Static files via WhiteNoise. Tests: `core/tests.py`, `core/tests_e2e_orcid.py`; `ruff` configured; `uv lock --check` clean.
- Installed, unused: `pyoxigraph`.

## Frontend (`frontend/`)
- React 19, Vite 8, TypeScript 6, shadcn/ui, Tailwind v4, React Router 7, TanStack Query 5.
- Themes (WP-028): `src/themes/neutral.css` (`:root`) and `nfdi4objects.css` (`:root[data-theme=…]`, PT Sans), light + dark, chosen at
  build time by `VITE_THEME` (root `.env`, Vite `envDir: ".."`; Docker build arg); `src/themes/index.ts` (`theme`, `applyTheme`,
  publishers from the git-ignored `src/themes/<name>/brand/`, `host` and `credits` per theme); `components/branding.tsx` (`PublisherLogos`,
  `AppTile`); contrast test over every theme × mode.
- App frame (WP-073): `components/site-header.tsx` (`SiteHeader`: host portal left, department + `ModeToggle` right; `SidebarToggle`
  on app pages), `components/mode-toggle.tsx` (Light / Dark / System; `theme-provider` follows the system via `matchMedia`, no key
  shortcut), `components/app-footer.tsx` (publisher logos, license | holder year, authors, Impressum | Datenschutz; neutral: license +
  source link). Same header and footer in `AppLayout` and `AuthLayout`. Root `LICENSE`: MIT, LEIZA.
- Router: data router (`createBrowserRouter` in `main.tsx`, one catch-all route; `App.tsx` keeps the `<Routes>` tree); tests use
  `createMemoryRouter` (`src/test/render.tsx`, optional `history`).
- UX (WP-071, ADR-0023): UI words per `docs/design/ui-glossary.md` (de + en); shared `components/page-header.tsx` (one primary action),
  `components/technical-details.tsx` (`TechnicalDetails` closed panel with copy, `Advanced`), `components/download-menu.tsx`
  (`linkedDataDownloads` in `lib/export-urls.ts`), `lib/licenses.ts` (license names). Tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Routes (`App.tsx`): `/` project list (kind filter `?kind=`, "Import from file" menu + "New project" for logged-in users), `/setup` step-by-step setup,
  `/p/:slug` project page (`layouts/ProjectLayout.tsx`: title + plain meta line, ⋯ menu with copy web address and owner-only delete; documentation
  opens on records, overview at `/p/:slug/overview`; tab routes from
  `components/project/project-tabs.ts`: overview with plain facts, import summary and a technical panel (documentation: form version + dialog),
  versions with a download menu; documentation also records (`/records`, `/records/new`, `/records/:id`); vocabularies also concepts (table | tree,
  remembered per project, language switch) and concept scheme; ontologies also classes (tree) and properties (table); every kind a members tab: list for readers, add by ORCID iD / change role /
  remove for owners, `components/members/`, `hooks/use-members.ts`), not-found page; auth callback/error.
  Profiles also a **Form** tab (`/form`, WP-022): form designer `components/profile-editor/` (working copy `lib/profile-draft.ts`
  `ProfileDraft`: sections, move, remove, groups; field cards by group with sections opening in place; settings sheet in plain language:
  labels/help de + en, importance, more than once, input type from the fitting widgets, allowed values with labels, vocabulary + starting
  terms; closed "Technical details"; groups dialog; explicit save with leave guard, 409 conflict dialog; read-only for frozen/readers).
  "Publish version" in every releases tab (editors/owners, not frozen), "Make my own copy" (derive) on profile overviews;
  `hooks/use-profile.ts`; `components/section-nav.tsx` shared with the record form.
  Sidebar: all projects, projects by kind, setup, own projects.
- Projects and imports: `hooks/use-projects.ts` (list, detail with 404 → `null`, create — documentation pins its form in the same step (B5) —, delete),
  `hooks/use-import.ts`; `components/projects/` (table with `ProjectMeta` line, kind filter, create dialog with `FormVersionField` — recommended form from `VITE_RECOMMENDED_FORM`, `lib/forms.ts` —, short name
  from the title under Advanced), `components/imports/` (`ImportFlow`: file, "change it here?" with the recommended answer, short name/visibility/
  namespace under Advanced, dry run → `ImportSummary` + full `ImportReport` in the panel → import; `ImportMenu`/`ImportDialog`; `SetupWizard`).
- Browsers (WP-021): `components/resources/` (`ResourceTree` renders children on expand, filter keeps paths; `ResourceDetail` side panel,
  selection in `?item=`; `ResourceFields`/`PropertyValue` render any stored value by the registry), `components/vocabulary/`, `components/ontology/`;
  `hooks/use-resources.ts`, `lib/tree.ts`, `lib/resources.ts`. Read-only.
- `VocabularyPicker` (WP-023, `components/vocabulary-picker/`, used by the record form for concept fields):
  props `id, value, onChange, bindings, disabled`, value `ConceptValue` (`types.ts`: picked `{uri, label}`, manual `{uri, unverified}`,
  free text `{text, lang}`); bindings without `source` resolve by scheme URI on the client (`use-binding-sources.ts`); search (cmdk,
  300 ms debounce, ≥ 2 characters, scheme + roots), lazy browse tree from the binding roots, leaf rule, manual URI (`allow_manual`),
  free text always; value display with path and URI tooltip. New dependency `cmdk` (shadcn `command`, `popover`).
- Shared: `components/values/` (`LangText` with marked fallback, `ExternalLink` http(s) only, `CopyButton`), `components/problem-alert.tsx` +
  `lib/api-errors.ts` (API error bodies → message, details, field errors), `components/choice-group.tsx`, `lib/roles.ts` (buttons only).
- e2e: Playwright (Chromium) in `frontend/e2e/`, `make e2e` on its own database `<db>_e2e` (`manage.py e2e_database` recreates it per run)
  and own servers (:8001/:5174, Vite proxy target `BACKEND_URL`), login via `manage.py e2e_session`
  (no HTTP route; both refuse in production and without `DEBUG`/`E2E=1`, shared guard `core/management/e2e.py`); flow: three-file setup with the seeds. CI job `e2e`. allauth client generated from allauth's spec
  (`src/api/allauth/`), wrapped by `src/lib/auth-client.ts`; the session user carries `orcid` (`users.adapters.HeadlessAdapter`);
  email is optional at ORCID signup (Q7), the user menu then shows the ORCID iD.
- App API: generated client `src/api/app/` (`@hey-api/openapi-ts`, TanStack Query options) from the committed spec `openapi/app.json`;
  `make api` regenerates, CI `make api-check` fails when stale; `src/lib/api-client.ts` adds CSRF.
- i18n: `i18next` + `react-i18next`, `src/i18n/{de,en}.json` (typed keys), language switch in the user menu. ESLint rejects raw HTML and
  hardcoded UI text in app components (all of `src/components/` except `ui/`); `scripts/test.sh` rejects `fetch(` outside `src/api/`.
- Vite proxy covers `/api`, `/_allauth`, `/accounts`. `scripts/test.sh` runs typecheck, lint, vitest, build.
- Tests: vitest + React Testing Library, conventions and fixtures (`src/test/fixtures.ts`) in `frontend/README.md`.
- Record form (WP-024, own renderer, ADR-0003): `components/record-form/` renders every construct of `ProfileSchemaBuilder` (scalars,
  choice fields (`choice-field.tsx`: ≤ 5 options radio group with "not stated", else select; yes/no for `xsd:boolean`), dates with a
  calendar (`date-field.tsx`, shadcn `calendar`, dependency `react-day-picker`; free text stays possible), concept via `VocabularyPicker`, references with identifier suggestions, inline sections, intermediate steps, repeats, `@value`,
  groups as navigation, drill-down beyond level 3) over its own state (path arrays; record keys may contain `.`/`/`); ajv 2020 without
  format checks (`validation.ts`); obligation filter (mandatory + conditional by default, `localStorage`). `components/records/` (list
  with issue badges/filter, editor with explicit save and three-way merge on 409 via `lib/record-merge.ts`, merge dialog, pin dialog);
  `hooks/use-records.ts`; leave dialog for unsaved changes on every navigation incl. back/forward (`hooks/use-unsaved-changes-guard.ts`,
  `useBlocker`), browser drafts with restore (`hooks/use-record-draft.ts`, `lib/record-drafts.ts`), stable keys for repeated entries. Spike removed.
  WP-025: Turtle/JSON-LD download links (`lib/export-urls.ts`, `records/rdf-downloads.tsx`) on record page, list and documentation releases;
  `records/shacl-report.tsx` (on demand, per record with jump to the field, or per project with record links).

## Repo
- Docker: `docker-compose.yml` (db, backend = Gunicorn non-root, web = unprivileged nginx on :8080), `docker-compose.dev.yml` (db port for local dev).
  Make targets: `db`, `db-reset` (recreate + migrate, dev and stack share the db), `up`, `down`, `logs`, `backup`, `restore FILE=…`, `api`, `api-check`.
- CI: `.github/workflows/ci.yml` runs the roadmap check, `make setup` and `make test` on push/PR with a PostgreSQL service.
- Fixtures: `fixtures/csv/sample-vocabulary.csv` (15 concepts, 3 levels, ADR-0007 header). Seeds: `fixtures/seeds/` (conservation thesaurus, KuR ontology, KuR shapes); they must follow `docs/import-formats.md` (pending changes listed there).
- Reference only: `docs/reference/` (Pydantic drafts, legacy property mappings).
- Namespaces of others (read via import/adapters, never re-minted for uploaded data): `https://www.w3id.org/archlink/terms/conservationthesaurus/`,
  `https://www.w3id.org/conservation/terms/` (metadata, ontology, shapes). Platform namespace: `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002).
