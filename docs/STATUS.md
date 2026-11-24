# STATUS (2026-11-24)

Present tense, one page: **rules an agent would not find by searching**, not how things work. History goes to `CHANGELOG.md`.
Per package: replace your area's line; add one only for a new area. Over 1000 words the batch end compacts once (AGENTS.md).

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (operation ids = view names), allauth headless, ORCID the only login (iD + name only).
  PostgreSQL 17 only. Every `ServiceError` has a code (ADR-0027). Private projects answer 404 to non-members; writes
  need session + CSRF.
- Projects: modes `new`/`frozen`/`continued`/`reused` (ADR-0020); slug fixed at creation (ADR-0031); namespace/URI editable
  until the first release; a last owner cannot leave. Headers live on `Project` (writes send `revision`).
- Resources: all traversal in `GraphService`; hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. `inverseOf` stored once, a pair follows on edit (`PropertyRules`).
  Deprecating with an internal `replaced_by` moves the project's own `{ref}` links of active entries to the replacement
  (`LinkInheritance`, records included; other projects untouched).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable; freeze published resources. `ReleaseChain` walks the snapshots' `imports` (cycles end;
  unreadable releases skipped); `.live` starts from the current project.
- Imports: never the network; strict per Q27 (ADR-0029 § 1 fallbacks). Frozen new editions: diff by local id, removed → deprecated.
- Profiles: `class_forms` (one per class, named by it, ADR-0031 § 3) + `default_class`; `PUT` needs `revision`. Nesting `inline` |
  `list` (stored only in the child's back reference) | `reference`. A term field without own bindings uses its class form's
  `vocabulary_defaults` (not in SHACL, Q120). A `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); `local_id` is a notation (`NotationGenerator.claim`, shared with `ResourceService`), never changed (ADR-0031);
  class forms have no identifier field. Deprecated records are read-only and hidden from lists, search and linked lists; writes
  and re-pin lock the `Project` row (ADR-0024). Every write rewrites its `ResourceLink` rows (`RecordLinks`).
  Names only via `RecordNames` (never stored). `/api/records/search` starts every group from `visible_projects`. `sameAs`/`seeAlso`
  are top-level record keys outside the fields (`LINK_KEYS`). Connections (`GraphService.incoming`): rows of other
  `visible_projects` to the entry or, unresolved, to its URI.
- Vocabulary sources: other projects see only released concepts.
- Organisations (ADR-0026): created only by `manage.py create_organisation`; the last admin stays.
  Segments and project slugs are reserved against each other (both checks in the services). Permissions never read `source`.
  Organisation projects (`Project.organisation`, fixed at creation by a member) live at `BASE_URI/segment/slug/`; every platform
  URI lookup goes by (segment, slug) (`PlatformUri.projects()`). Organisation roles grant nothing in projects; only losing the last
  member owner makes the admins owners (`FallbackOwners`); lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Report and export are cached only after the permission check.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; the committed `openapi/app.json` is checked by `make api-check`.
  ESLint rejects raw HTML and hardcoded UI text.
- UX (ADR-0023): glossary, `PageHeader` (one primary action), `TechnicalDetails`; tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Ontology editor: properties are written by value type (`lib/value-types.ts`), never by OWL type; term classes are recognised
  inside the project only. No CRM checks (WP-208): CRM is built on like any data model.
  `nodeHeight` (`lib/graph-layout.ts`, also counts the kind icon) and `class-node.tsx` change together; dagre gets real node sizes
  and label room (no overlaps, KuR-sized test). Graph nodes have a `kind` (own / term / built-on / outside), drawn by token
  (`--graph-*`, contrast-tested) plus icon or dashed border and named in the legend; built-on classes that are only parents are what
  the switch hides (WP-193 D4). Classes and properties are a table with the class graph
  beside it (`OntologySplitView`, no ontology tree, no class drags; one selection, `useOntologyView`), parents named in plain words
  (`lib/entry-names.ts`); both pages share one no-longer-in-use switch (`useOntologyFilters`). Graphs use `components/graph/` (`GraphView`, `GraphCanvas`), which imports no
  domain code: the builder makes the whole graph, `lib/graph-focus.ts` cuts the part around the focus (relations only, D1); focus is
  local state, the selection stays `?item=`. Entry actions come from one list (`useEntryActions`) for the graph's menus and the
  detail panel (not modal beside table and graph). Parents (`subClassOf`/`subPropertyOf`) are set only through "Based on"
  (`BasedOnField`, chosen in `FieldInput` when the context has `ontology`): this model, the built-on releases, then the newest
  release of every other readable data model (only this model unless `isReusing`, WP-159 D2); a pick from another model adds it
  (`POST /imports`, after a confirmation) and takes the entry in, so the value is always `{ref}`. Release trees: `lib/based-on.ts`
  → `ResourceTree` read-only (`note`, `reveal`).
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); a per-entry override is a nested `FieldScope`.
- Record pages: `records/new[?class=<IRI>]` (IRI matched against pinned class forms), `records/:recordId` takes the
  notation; the optional typed code sits in `TechnicalDetails` of new records only. "+ add" =
  `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that class form. *Pick
  existing*: own hit `{ref}`, others `{uri, label}` (label never refreshed, Q125), typed address `{uri}` after `safeHttpUrl`.
  `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; every record save refetches all connections.
  Records and resources share `DeprecateResourceDialog` (the picker is a child).
- Organisation page `/o/:segment` (public): identifiers only as `ExternalLink` (text = host); members for admins only.
  `components/members/` serves projects and organisations via the wrapper (`MemberScope`), never a copy. "Belongs to" shows only
  for callers with an organisation role. Built-on URIs: snapshot namespace, else the server's `effective_namespace`, never built
  from the slug.
- Form designer: all class forms go through `FormsDraft`, saved in one `PUT`.
- Tests: the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is
  generator output (`core/tests_record_fixture.py`). Backend test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test`; exceptions in `scripts/check_rules_allow.json` only shrink.
  `core/tests_permissions_sweep.py` sends a minimal valid request to every path operation.
- Seeds: `make demo` seeds without an owner; `seed_example` puts `kur-example` into `werkstatt` by setting `organisation` right
  after create (Q154 c). Thesaurus and CRM never edited; KuR ontology and profile regenerated by `fixtures/build/build.py`
  (byte-reproducible, Q109); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses). KuR form `0.4`
  (object as hub): every relation is an own KuR property of `fixtures/build/kur-relations.csv` (event → object, WP-182).
- Audits (`docs/audit/README.md`, test pass `make test-audit`): one strict xfail / `it.fails` per open
  finding in `core/tests_audit.py`, `src/test/audit.test.tsx` (a fix removes it).
