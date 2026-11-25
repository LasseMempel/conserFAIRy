# STATUS (2026-11-25)

Present tense, one page: **rules an agent would not find by searching**. History goes to `CHANGELOG.md`.
Per package: replace your area's line; add one only for a new area. Over 1000 words the batch end compacts once (AGENTS.md).

## Backend (`backend/`)
- Operation ids = view names; ORCID the only login (iD + name only). Private projects answer 404 to non-members; writes need
  session + CSRF.
- Projects: namespace/URI editable until the first release; a last owner cannot leave; header writes send `revision`.
- Resources: hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. `inverseOf` stored once, a pair follows on edit (`PropertyRules`).
  `LinkInheritance` moves own `{ref}` links of active entries to an internal `replaced_by` (ADR-0031).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable; freeze published resources. `ReleaseChain` walks the snapshots' `imports` (cycles end;
  unreadable releases skipped); `.live` starts from the current project.
- Imports: strict per Q27 (ADR-0029 § 1 fallbacks). Frozen new editions: diff by local id, removed → deprecated.
- Profiles: `class_forms` (one per class, named by it, ADR-0031 § 3) + `default_class`; `PUT` needs `revision`. Nesting `inline` |
  `list` (stored only in the child's back reference) | `reference`. A term field without own bindings uses its class form's
  `vocabulary_defaults` (not in SHACL, Q120). A `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); `local_id` is a notation (`NotationGenerator.claim`, shared with `ResourceService`). Deprecated records are read-only and hidden from lists, search and linked lists; writes
  and re-pin lock the `Project` row (ADR-0024). Every write rewrites its `ResourceLink` rows (`RecordLinks`).
  Names only via `RecordNames` (never stored). `/api/records/search` starts every group from `visible_projects`. `sameAs`/`seeAlso`
  are top-level record keys outside the fields (`LINK_KEYS`). Connections (`GraphService.incoming`): rows of other
  `visible_projects` to the entry or, unresolved, to its URI. Validator and RDF writer read values only through
  `record_values.py` (`lexical`, `is_empty`): what one calls empty or ill-typed the other skips or writes as plain text.
- Vocabulary sources: other projects see only released concepts.
- Organisations (ADR-0026): created only by `manage.py create_organisation`; the last admin stays. Segments and project slugs
  are reserved against each other (both checks in the services). Permissions never read `source`. `Project.organisation` is fixed
  at creation by a member; every platform URI lookup goes by (segment, slug) (`PlatformUri.projects()`). Organisation roles grant nothing in projects; only losing the last
  member owner makes the admins owners (`FallbackOwners`); lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Report and export are cached only after the permission check.
- Exports (WP-036): every RDF writer sits on `exporters/output.py` (formats, prefixes, file names, `ExportCache`); entries of
  vocabularies/ontologies via `ResourceRdfWriter` from live rows or a snapshot (`ProjectContent`), so a release export is its
  snapshot. Every project download is `/rdf` and `/releases/{v}/rdf` (WP-047): the kind picks the download
  (`project_rdf.DOWNLOADS`: SKOS + CSV, OWL + RDF/XML, SHACL, records), the download its `FORMATS` (other formats 422
  `export.wrong_kind`) and the `<kind>` of `<slug>[-<version>].<kind>.<ext>`; a form's live shapes carry the profile ETag. One entry
  (WP-212): `resources/item/rdf?id=` (`EntryRdfService`, the kind's writer without header) and `records/{id}/rdf`, each also under
  `releases/{v}/` (the snapshot row), never cached; shown by `EntryRdf` inside `TechnicalDetails` only. Menus: `projectDownloads`. Every CSV cell goes through `csv_cell` (formula prefix `'`).
  OWL: foreign = outside the namespace (`UriBuilder.is_own`), written bare; frozen projects: all own. `owl:imports` only of
  readable built-on releases (`BuiltOn`, part of the cache key).
- Resolver (WP-038): `id/<path>` (plain Django view, `core/api/resolver.py`; nginx forwards `/id/`) reads URIs only through
  `UriBuilder.split` and answers 303 (`Vary: Accept`) to `FRONTEND_BASE_URL` + the app page or the latest release's RDF (a version
  IRI: its release); unknown, private, unreleased and foreign-namespace URIs the same plain 404. Targets are built from DB rows only.
- `backend/spikes/` is not app code: spike scripts and their tests (WP-214 JSON-LD), deleted when Q168 is decided; never import
  them from `core/`.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; the committed `openapi/app.json` is checked by `make api-check`.
  ESLint rejects raw HTML and hardcoded UI text.
- Ontology editor: properties are written by value type (`lib/value-types.ts`), never by OWL type; term classes are recognised
  inside the project only; no CRM checks (WP-208). `nodeHeight` (`lib/graph-layout.ts`, also counts the kind icon) and `class-node.tsx` change together; dagre gets real node sizes
  and label room (no overlaps, KuR-sized test). Graph node `kind`s are drawn by token (`--graph-*`, contrast-tested) plus
  icon or dashed border; the switch hides built-on classes that are only parents. Classes and properties: table + class graph (`OntologySplitView`,
  one selection `useOntologyView`, filters `useOntologyFilters`), parents named by `lib/entry-names.ts`. Graphs use `components/graph/` (`GraphView`, `GraphCanvas`), which imports no
  domain code; `lib/graph-focus.ts` cuts the part around the focus (relations only); focus is local state, the selection `?item=`. Entry actions: one list (`useEntryActions`) for graph menus and detail panel. Parents (`subClassOf`/`subPropertyOf`) are set only through "Based on"
  (`BasedOnField`, chosen in `FieldInput` when the context has `ontology`): this model, the built-on releases, then the newest
  release of every other readable data model (only this model unless `isReusing`, WP-159 D2); a pick from another model adds it
  (`POST /imports`, after a confirmation) and takes the entry in, so the value is always `{ref}`. Release trees: `lib/based-on.ts`
  → `ResourceTree` read-only (`note`, `reveal`).
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); a per-entry override is a nested `FieldScope`.
- Record pages: the typed code sits in `TechnicalDetails` of new records only. "+ add" =
  `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that class form. *Pick
  existing*: own hit `{ref}`, others `{uri, label}` (label never refreshed, Q125), typed address `{uri}` after `safeHttpUrl`.
  `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; every record save refetches all connections.
  Records and resources share `DeprecateResourceDialog` (the picker is a child).
- Organisation page: identifiers only as `ExternalLink` (text = host); members for admins only. `components/members/` serves
  projects and organisations via `MemberScope`. "Belongs to" shows only for callers with an organisation role. Built-on URIs: snapshot namespace, else the server's `effective_namespace`, never built
  from the slug.
- Form designer: all class forms go through `FormsDraft`, saved in one `PUT`. Field candidates: own model open, every built-on
  model in one closed "More properties" (source only in `TechnicalDetails`).
- Tests: the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is
  generator output (`core/tests_record_fixture.py`). Backend test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test`; exceptions in `scripts/check_rules_allow.json` only shrink.
  `core/tests_permissions_sweep.py` sends a minimal valid request to every path operation.
- Seeds: `make demo` seeds without an owner; `seed_example` sets `organisation` right after create (Q154 c). KuR ontology and
  profile are byte-reproducible (Q109); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses). KuR form `0.4`
  (object as hub): every relation is an own KuR property of `fixtures/build/kur-relations.csv` (event → object, WP-182).
- Audits (`make test-audit`): one strict xfail / `it.fails` per open finding (a fix removes it).
