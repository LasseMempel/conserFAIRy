# STATUS (2026-11-17)

Present tense, one page: **which rules hold and where an agent would not find them by searching**, not how things work and not
lists of classes or folders. History goes to `CHANGELOG.md`. Per package: replace the line of the area you changed; add a line only
for a new area. Over 950 words `make next` warns; the batch end compacts the file once (AGENTS.md § Batch cycle).

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (operation ids = view names), allauth headless, ORCID the only login (iD + name only).
  PostgreSQL 17 only. Every `ServiceError` has a code (ADR-0027). Private projects answer 404 to non-members; writes
  need session + CSRF.
- Projects: modes `new`/`frozen`/`continued`/`reused` (ADR-0020); slug fixed at creation (`project.slug_fixed`, ADR-0031);
  namespace/URI editable until the first release; a last owner cannot leave. Headers live on `Project` (writes send `revision`).
- Resources: all traversal in `GraphService`; hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. Properties: `domain`/`range` lists, `inverseOf` stored once, a pair follows on
  edit (`PropertyRules`). Deprecating with an internal `replaced_by` moves the project's own `{ref}` links of active resources
  to the replacement (`LinkInheritance`, records included; other projects untouched).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs; refusals name no project.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project (WP-186 D1). Only own referrers block a delete.
- Releases: immutable; freeze slug and published resources. `ReleaseChain` walks the snapshots' `imports` (cycles end;
  unreadable releases skipped); `ReleaseChain.live` starts from the current project.
- Imports: never the network; strict per Q27 with the ADR-0029 § 1 fallbacks. New editions of frozen projects: diff by local id,
  removed → deprecated.
- Profiles: `class_forms` (one per class, named by it: no word, ADR-0031 § 3; nameless classes by their local name) +
  `default_class`; `PUT` needs `revision`. Nesting `inline` | `list` (stored only in the child's back reference) | `reference`.
  A term field without own bindings uses its class form's `vocabulary_defaults` (`effective_fields`; not in SHACL, Q120). A
  `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into. Bump `SCHEMA_VERSION` when generated schemas change.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); `local_id` is a notation (`NotationGenerator.claim`, shared with `ResourceService`; typed `notation` on create),
  never changed afterwards (ADR-0031); class forms have no identifier field. Deprecated records (`…/records/{id}/deprecate`,
  same service rules as resources) are read-only and hidden from lists, search and linked lists; writes and re-pin lock the `Project` row (ADR-0024). Every write rewrites
  its `ResourceLink` rows and its parents' linked-list issues (`RecordLinks`). Names only via `RecordNames` (computed, never
  stored). `/api/records/search` starts every group from `visible_projects`; picks from
  other projects are stored `{uri, label}`, the label never refreshed. `sameAs`/`seeAlso` are top-level record keys outside the
  fields (`LINK_KEYS`). Connections (`GraphService.incoming`): rows of other `visible_projects` to the entry or, unresolved, to
  its URI.
- Vocabulary sources: other projects see only released concepts.
- Organisations (ADR-0026): created only by `manage.py create_organisation` (re-run with `--admin` adds an admin), never through
  the API; list and detail public, members list for members; admins manage members, the last admin stays (`organisation.last_admin`).
  Segments and project slugs are reserved against each other (both checks in the services). Permissions never read `source`.
  Organisation projects (`Project.organisation`, fixed at creation by a member) live at `BASE_URI/segment/slug/`; every platform
  URI lookup goes by (segment, slug) (`PlatformUri.projects()`). Organisation roles grant nothing in projects; only losing the last
  member owner (leaving, removal from the organisation) makes the admins owners (`FallbackOwners`); lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths; placeholder `SECRET_KEY` refused when `DEBUG` is off.
  Project-wide report and export are cached only after the permission check.

## Frontend (`frontend/`)
- Path prefix from `URL_PREFIX` at build time; absolute paths outside the router via `lib/paths.ts`. `fetch(` outside `src/api/`
  fails tests; the committed `openapi/app.json` is checked by `make api-check`.
- ESLint rejects raw HTML and hardcoded UI text in `src/components/`.
- UX (ADR-0023): glossary, `PageHeader` (one primary action), `TechnicalDetails`; tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Themes: one `VITE_THEME` build per theme; contrast test per theme × mode.
- Ontology editor: properties are written by value type (`lib/value-types.ts`), never by OWL type; term classes are recognised
  inside the project only. CRM hints (`OntologyChecks`) only when the chain holds the CRM release (by ontology IRI); any
  `cidoc-crm.org` ancestor counts. `nodeHeight` (`lib/graph-layout.ts`) and `class-node.tsx` change together ("+ value":
  `hasValueButton`); class views and property table share one no-longer-in-use switch (`useOntologyFilters`).
- Resource editor: context comes from `EditorProvider` (`useEditor()` throws outside; tests use `renderInEditor`); a per-entry
  override is a nested `FieldScope`, never a prop.
- Record pages: `records/new[?class=<IRI>]` pass `isNew` to `RecordPage` (the IRI only matched against the pinned class forms,
  `formByClass`), `records/:recordId` takes the notation; the optional typed code sits in `TechnicalDetails` of new records only.
  "+ add" = `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that class form
  (`linkPreset`). *Pick existing*: an own hit is stored `{ref}` (`notationUnder`), others `{uri, label}` (UI language, Q125), a
  hand-typed address `{uri}` only after `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm` (`SameAsSection`), never as
  class form fields; every record save refetches all connections. A new record opens at its notation once saved; deprecated records are read-only. Records and resources share
  `DeprecateResourceDialog` (the picker is a child; a `RecordPicker` outside a form takes `slug`).
- Organisation page `/o/:segment` (public): identifiers only as `ExternalLink` (text = host), addresses in `TechnicalDetails`;
  members for admins only. `components/members/` serves projects and organisations: data, mutations and roles come from the
  wrapper (`MemberScope`), never a copy.
- "Belongs to" (`BelongsToField`) shows only for callers with an organisation role; `ProjectMeta` links the organisation.
  Built-on URIs: snapshot namespace, else the server's `effective_namespace`, never built from the slug.
- Form designer: all class forms go through `FormsDraft`, saved in one `PUT`; *linked list* (top-level relations only)
  adds/removes the child's back reference.
- Tests: the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is
  generator output (`core/tests_record_fixture.py`). Backend test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test`; exceptions in `scripts/check_rules_allow.json` only shrink.
  `make format` before committing; the reformat commit is in `.git-blame-ignore-revs`. `core/tests_permissions_sweep.py` sends a
  minimal valid request to every `{slug}` operation.
- CI: `ci.yml`, `roadmap.yml`, `release.yml` (tag `v*.*.*` → ghcr.io).
- Seeds: `make demo` seeds without an owner; `seed_example` puts `kur-example` into the invented `werkstatt` by setting
  `organisation` right after create (no member, Q154 c). Thesaurus and CRM never
  edited; KuR ontology and profile regenerated by `fixtures/build/build.py` (pages from the `mode` column, named by class, byte-reproducible,
  Q109); `fixtures/examples/` follows the app (`"class"` names an entry's page, `{"ref": "#key"}` for generated addresses). Foreign seeds keep their namespaces.
- Audit 2026-11: each finding is a roadmap row or an open question; one strict xfail / `it.fails` per open finding in
  `core/tests_audit.py` and `src/test/audit.test.tsx`; a fix removes the marker.
