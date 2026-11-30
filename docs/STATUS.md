# STATUS (2026-11-27)

One page: **rules an agent would not find by searching** (history: `CHANGELOG.md`; upkeep: AGENTS.md).

## Backend (`backend/`)
- Operation ids = view names; ORCID the only login (iD + name only). Private projects answer 404 to non-members; writes need
  session + CSRF.
- Projects: namespace/URI editable until the first release, never moving a kept URI between own and foreign; last owner stays; header writes send `revision`. `origin` is provenance: only `frozen` changes behaviour (read-only).
- Resources: hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. `inverseOf` stored once, a pair follows on edit (`PropertyRules`).
  `LinkInheritance` moves own `{ref}` links of active entries to an internal `replaced_by` (ADR-0031).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs. Own = inside the effective namespace
  (`UriBuilder.owns`, ADR-0032), all else foreign and read-only; no copy inside the own namespace (Q179). A local id is a full address iff it starts with a `scheme:` (`identifiers.ABSOLUTE`,
  browser `isAbsoluteId`). Namespaces take any scheme (Q182); one ending with `:` derives no project URI, so the project stores one.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI only
  in its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable, freezing published resources. `ReleaseChain` walks snapshot `imports` (cycles end, unreadable skipped).
  Vocabulary sources show other projects only released concepts.
- Imports: strict per Q27 (ADR-0029 § 1). Frozen new editions diff by local id, removed → deprecated. `continued` imports with
  `addresses=conserfairy` mint notations for entries inside the file's namespace, old URIs become matches. File codes stay as
  `data.notation` (unless `codes=conserfairy`), unique per project, fixed.
- Profiles: `class_forms` (one per class, page order = order added; no start page: callers name the class); `PUT` needs `revision`. No stored mode (WP-227): an entity field to a
  class with a page links records, stored here (last step forward) or read back from the target, which holds the forward field
  (inverse); else a part. `ProfileTree(fields, pages)` derives it; a path ends at a page. A term field without own bindings uses its class form's `vocabulary_defaults`
  (Q120). A `sh:node` to a root shape is a relation, never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017). Deprecated records are read-only and hidden; writes and re-pin lock the `Project` row (ADR-0024) and rewrite
  `ResourceLink` rows. Names only via `RecordNames` (never stored). Search and connections start from
  `visible_projects`. `sameAs`/`seeAlso` are top-level keys. Values are read only through `record_values.py`.
- Graph: `GET projects/{slug}/graph?id=&depth=1–50`, one rule for every kind: all `ResourceLink` rows, both directions, own
  active entries expanded, the rest outer nodes; incoming rows only from `visible_projects`; an unreadable
  target is a nameless address; an unresolved address is named by its single readable entry. Cap 500 nodes; without `id` the whole
  project (all active entries as ring 0), never cut: above the cap `too_large` with its most connected entry as `start`.
- Organisations (ADR-0026): only via `manage.py create_organisation`; segments and project slugs reserve each other. Permissions never read `source`; organisation roles grant nothing in projects; lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Caches are read after the permission check.
- Exports: every RDF writer on `exporters/output.py`, entries from live rows or a snapshot (`ProjectContent`); a format outside
  the download's `FORMATS` is 422. One entry's RDF is never cached. OWL: `owl:imports` only of readable built-on releases.
- Resolver: `id/<path>` splits only via `UriBuilder.split`, 303 (`Vary: Accept`) to the app page or the latest release's RDF;
  unknown, private, unreleased and foreign URIs the same plain 404.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; ESLint rejects raw HTML and hardcoded UI text.
- Ontology editor: properties are written by value type (`lib/value-types.ts`); term classes are recognised inside the project
  only. `nodeHeight` and `class-node.tsx` change together. `components/graph/` imports no domain code; focus is local state, the
  selection `?item=`. Classes and properties pages: graph or table (view kind `model`, one choice per data model, graph first).
  Parents are set only through "Based on": a pick from another model adds it (`POST /imports`), so the value is always `{ref}`.
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); per-entry overrides are nested `FieldScope`s.
- Record pages: no start page; `records/new` without `class` lists the pages. "+ add" = `records/new?class=<IRI>&link=<back>&to=<address>`, only where `back` is a reference of that class
  form. *Pick existing*: own `{ref}`, others `{uri, label}` (never refreshed, Q125), typed `{uri}` after `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; a save refetches all connections
  and graphs. Records page: table or graph (view kind `records`, table first); the graph asks the whole project first (too
  large: the server's start, 2 steps), then one neighbourhood per focus and depth (`ALL_STEPS` = server `MAX_DEPTH`), nodes keyed
  `slug:local_id`, around another project's entry only this project's records; leaves never show addresses, codes or names.
- Graphs: toolbar over the canvas, height from the window (`GraphFrame`). Side panel (slot `panel`): open state per browser and
  graph, closes the app sidebar via `setOpen(…, false)` (no cookie); records: groups = pinned class forms,
  filters via `filterGraph` before layout; classes (`useClassPanel`) only list. Tab switch and actions: `TabActions`.
- Organisation page: identifiers only as `ExternalLink` (text = host); members for admins only. Built-on URIs: snapshot
  namespace, else the server's `effective_namespace`, never built from the slug.
- Form designer: all class forms via `FormsDraft`, one `PUT`; built-on models' fields in one closed "More properties".
- Tests: the SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is generated
  (`core/tests_record_fixture.py`). Backend test modules never import from each other.

## Repo
- Hardening: entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: exceptions in `scripts/check_rules_allow.json` only shrink.
  `core/tests_permissions_sweep.py` calls every path operation with a minimal valid request.
- Seeds: `make demo` (no owner); `make badduerkheim ORCID=…` (second example, owned, in `gdke`). KuR ontology and profile are byte-reproducible (Q109; relations from
  `fixtures/build/kur-relations.csv`); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses).
- Audits (`make test-audit`): one strict xfail / `it.fails` per open finding.
