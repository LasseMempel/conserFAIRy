# STATUS (2026-11-16)

Present tense, one page: **which rules hold and where an agent would not find them by searching**, not how things work and not
lists of classes or folders. History goes to `CHANGELOG.md`. Per package: replace the line of the area you changed; add a line only
for a new area. Over 950 words `make next` warns; the batch end compacts the file once (AGENTS.md § Batch cycle).

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (`core/api/`, operation ids = view names), allauth headless, ORCID the only login (record
  trimmed to iD + name). PostgreSQL 17 only (`pg_trgm`).
- `core`: input types and `clean_text` in `schemas/fields.py`; every `ServiceError` has a code (ADR-0027). Private projects answer
  404 to non-members; writes need session + CSRF.
- Projects: kinds vocabulary/ontology/profile/documentation; modes `new`/`frozen`/`continued`/`reused` (ADR-0020); namespace/URI
  editable until the first release; the last owner cannot leave.
- Resources: `Resource`/`ResourceLink`, all traversal in `GraphService`; hierarchies acyclic; deprecation via `replaced_by`;
  edits send `updated_at` (409); the type is fixed except datatype ↔ object property while in no release.
  Properties: `domain`/`range` lists, `inverseOf` stored once; a pair follows on edit (`PropertyRules`), values have no reverse
  name or class range. Headers live on `Project`, never as a `Resource`; header writes send `revision`.
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs; reused elements need a readable release of the
  defining project; refusals name no project. `LinkBuilder.resolve_uri`: same project → connected readable projects → single
  public match; platform URIs only to the defining project. Same foreign URIs in several projects only warn. Deletes detach other
  projects' links; only own referrers block.
- Releases: immutable snapshots; a release freezes slug and published resources; `frozen` refuses writes. Version IRIs: computed for
  platform projects, else the file's (`Release.version_iri`). `Project.imports`: one release per imported project, may cycle
  (CRMsci ↔ CRMinf: traverse with a visited set); an import of a missing version stays unresolved (only `seed_cidoc` names stand-ins).
- Imports (`services/importers/`): safe parsing, size limit, never the network; strict per Q27 with the ADR-0029 § 1 fallbacks; dry
  run. Newer editions of frozen projects: diff by local id, removed → deprecated.
- Profiles (WP-134): `class_forms` (one per class: word (required, unique, not `new`; defaults from the label, `-2` … when taken, Q117), identifier field, fields, groups, vocabulary defaults) + `default_class`.
  Nesting `inline` (part of) | `list` (linked list: stored only in the child's back reference, so no key in the parent; needs the
  child class form with that field) | `reference` (pick existing; target class form optional). SHACL: one `cfy:rootShape` per class
  form; import takes exactly one. `PUT` needs `revision`; upgrades to a newer ontology release with a check. Documentation projects pin a profile release.
- Records (WP-148, WP-155): `Resource` rows of documentation projects, one per thing, of any class form of the **pinned release**, each
  validated against its type's class form; structure errors block, the rest warns (ADR-0017); address `<word>/<id>` fixed at
  creation (`RecordAddress`, the API path; routes `records/{path}` after `…/export`); writes and re-pin lock the `Project` row
  (ADR-0024). Every write rewrites the record's `ResourceLink` rows (terms: `target_uri` only; `inverse` for `^P` steps) and the
  linked-list issues of its parents (`RecordLinks`); a linked list is read back via `GraphService.linked`, same project only; own
  linking records block a delete. Export Turtle/JSON-LD + SHACL report (root shapes target only the exported records).
- Vocabulary sources: an `internal` source per vocabulary project; other projects see only released concepts (Q81). Remote adapters
  not built yet.
- Seeds: `make demo` = `seed_cidoc` (CRM, extensions, CPM), thesaurus, KuR data model and form, invented example; seeds have no owner.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths; placeholder `SECRET_KEY` refused when `DEBUG` is off;
  allauth spec route only in `DEBUG`.
  Limits (`core/api/throttles.py`): uploads 10 MB, imports 30/h per user, anonymous exports 30/min, pages ≤ 500; project-wide
  report and export are cached only after the permission check.

## Frontend (`frontend/`)
- Path prefix from `URL_PREFIX` at build time; absolute paths outside the router via `lib/paths.ts`.
- API: generated clients `src/api/app/` (committed `openapi/app.json`; `make api`, CI `make api-check`) and `src/api/allauth/`;
  `fetch(` outside `src/api/` fails tests.
- i18n de + en with typed keys; ESLint rejects raw HTML and hardcoded UI text in `src/components/`.
- Editable copies keep their base version (ADR-0024): designer, record editor and browser drafts; form-less writes read the entry first.
- UX (ADR-0023): `docs/design/ui-glossary.md`, `PageHeader` (one primary action), `TechnicalDetails`; tier-1 tests assert no
  IRIs/CURIEs/CRM codes.
- Themes: tokens in `src/themes/*.css` per `VITE_THEME` build, light/dark/system, contrast test per theme × mode.
- Ontology editor (WP-124): properties are written by value type ("What is entered here?", `lib/value-types.ts`), never by OWL type
  or range input; term classes are classes under `crm:E55_Type` (model builds on CRM) or `skos:Concept`, recognised inside the
  project only (Q108). Class graph (WP-127): dagre only, positions never stored; node heights are estimated in
  `nodeHeight` (`lib/graph-layout.ts`, two label lines, `line-clamp-2` in `class-node.tsx`): change both together.
- Resource editor (WP-153): slug, field context, term classes and `builtOn` come from `EditorProvider` (`useEditor()` throws outside
  one; tests use `renderInEditor`); a per-entry override is a nested `FieldScope`, never a prop.
- Tabs of `/p/:slug/<tab>` in `components/project/project-tabs.ts`; record forms use the own renderer (`record-form/`, ADR-0003).
- Record pages (WP-135, WP-156): every class form has a word, so "New …" offers all of them; `records/new[/<word>]` pass `isNew` to `RecordPage` (App sits under the router's catch-all, whose `*`
  would read as an address); class forms and their names come from `pinned_profile.class_forms` (`lib/record-classes.ts`).
  Linked lists come from the UI schema's `ui:lists` (key, title, target class, `back` key path); "+ add" =
  `records/new/<word>?link=<back>&to=<address>`, applied only where `back` is a reference of that class form (`linkPreset`).
- Form designer (WP-156): edits all class forms through `FormsDraft` (`lib/forms-draft.ts`) and saves them in one `PUT`; the
  word of an added class form mirrors the backend's `word_for`/`free_word`; *linked list* (top-level relations only) adds the
  target class form if missing and its back reference, leaving it removes that back reference.
- Tests: vitest + RTL; the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); e2e Playwright
  (`frontend/e2e/`, `make e2e`, own CI job). Backend: shared fixtures in `core/conftest.py`, shared test data in `core/testing/`;
  test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy` (ERROR stops production); CSP in `frontend/nginx.conf.template` (`'unsafe-eval'`
  until WP-109); `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test` (size limits incl. a brace count for TS functions and components, raw SQL,
  published-standard seeds against the commit that added them, unused dependencies); exceptions in `scripts/check_rules_allow.json` (files,
  functions, dependencies) only shrink. Formatting: `make format` (ruff format, Prettier `ts`/`tsx`, 120 characters, no migrations);
  both test scripts check it; the reformat commit is in `.git-blame-ignore-revs`.
  `core/tests_permissions_sweep.py` sends a minimal valid request (from the live OpenAPI schema) to every `{slug}` operation.
- Docker Compose for dev and production (`docs/install.md`); CI: `ci.yml` (`make test`, skipped for docs-only), `roadmap.yml`
  (`make next`), `release.yml` (tag `v*.*.*` → images on ghcr.io).
- Fixtures: `fixtures/seeds/` (thesaurus and CRM never edited; KuR ontology and profile regenerated by `fixtures/build/build.py`
  to fit the app, Q109), `fixtures/examples/` (follows the app), `fixtures/csv/`. Platform namespace
  `https://www.w3id.org/conserfairy/{slug}/` (ADR-0002); foreign seeds keep theirs.
- Audit 2026-11 (`docs/audit/2026-11/`): each finding is a roadmap row or an open question; one strict xfail / `it.fails` per open
  finding in `core/tests_audit.py` and `src/test/audit.test.tsx`; a fix removes the marker.
