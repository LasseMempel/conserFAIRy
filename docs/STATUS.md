# STATUS (2026-11-27)

Present tense, one page: **rules an agent would not find by searching** (history: `CHANGELOG.md`; upkeep: AGENTS.md).

## Backend (`backend/`)
- Operation ids = view names; ORCID the only login (iD + name only). Private projects answer 404 to non-members; writes need
  session + CSRF.
- Projects: namespace/URI editable until the first release, never moving a kept URI between own and foreign; a last owner
  cannot leave; header writes send `revision`. `origin` is provenance: only `frozen` changes behaviour (read-only).
- Resources: hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. `inverseOf` stored once, a pair follows on edit (`PropertyRules`).
  `LinkInheritance` moves own `{ref}` links of active entries to an internal `replaced_by` (ADR-0031).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs. Own = inside the effective namespace
  (`UriBuilder.owns`; writes, OWL export and browser share it, ADR-0032), all else foreign and read-only; no copy
  inside the own namespace (Q179). A local id is a full address iff it starts with a `scheme:` (`identifiers.ABSOLUTE`,
  browser `isAbsoluteId`). Namespaces take any scheme (Q182); one ending with `:` derives no project URI, so the project stores one.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable; freeze published resources. `ReleaseChain` walks snapshot `imports` (cycles end, unreadable skipped).
  Vocabulary sources show other projects only released concepts.
- Imports: strict per Q27 (ADR-0029 § 1 fallbacks). Frozen new editions: diff by local id, removed → deprecated. `continued`
  vocabularies and data models choose `addresses`: `conserfairy` mints notations for entries inside the file's namespace before
  storing, old URIs become matches (a dry run mints others). File codes stay as `data.notation` (unless `codes=conserfairy`),
  unique per project, fixed, skipped by minting.
- Profiles: `class_forms` (one per class) + `default_class`; `PUT` needs `revision`. Nesting `inline` | `list` (stored only in
  the child's back reference) | `reference`. A term field without own bindings uses its class form's `vocabulary_defaults`
  (Q120). A `sh:node` to a root shape is a relation, never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017). Deprecated records are read-only, hidden from lists and search; writes and re-pin lock the `Project` row (ADR-0024)
  and rewrite their `ResourceLink` rows. Names only via `RecordNames` (never stored). Search and connections start from
  `visible_projects`. `sameAs`/`seeAlso` are top-level keys outside the fields. Values are read only through `record_values.py`.
- Graph (WP-042, WP-234): `GET projects/{slug}/graph?id=&depth=1–50` is one rule for every kind: every `ResourceLink` row, both
  directions, own active entries expanded, everything else an outer node; incoming rows only from `visible_projects`; an unreadable
  target is a nameless address; an unresolved address is named by its single readable entry. Cap 500 nodes; without `id` the whole
  project (all active entries as ring 0), never cut: above the cap `too_large` with its most connected entry as `start`.
- Organisations (ADR-0026): created only by `manage.py create_organisation`; segments and project slugs are reserved against each
  other. Permissions never read `source`; organisation roles grant nothing in projects; lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Caches are read only after the permission check.
- Exports: own JSON data format for every kind (Q168); every RDF writer sits on `exporters/output.py`; entries come from live rows or a
  release snapshot (`ProjectContent`). Downloads: kind → download → its `FORMATS` (else 422). One entry's RDF is never cached,
  shown only in `TechnicalDetails`. OWL: `owl:imports` only of readable built-on releases (in the cache key).
- Resolver (WP-038): `id/<path>` reads URIs only via `UriBuilder.split`, answers 303 (`Vary: Accept`) to the app page or the
  latest release's RDF (a version IRI: its release); unknown, private, unreleased and foreign URIs the same plain 404.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; the committed `openapi/app.json` is checked by `make api-check`.
  ESLint rejects raw HTML and hardcoded UI text.
- Ontology editor: properties are written by value type (`lib/value-types.ts`); term classes are recognised inside the project
  only. `nodeHeight` and `class-node.tsx` change together. `components/graph/` imports no domain code; focus is local state, the
  selection `?item=`. Classes and properties pages: graph or table (view kind `model`, one choice per data model, graph first).
  Parents are set only through "Based on": a pick from another model adds it (`POST /imports`), so the value is always `{ref}`.
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); a per-entry override is a nested `FieldScope`.
- Record pages: "+ add" = `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that
  class form. *Pick existing*: own hit `{ref}`, others `{uri, label}` (label never refreshed, Q125), typed address `{uri}` after
  `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; a save refetches all connections
  and graphs. Records page: table or graph (view kind `records`, table first); the graph asks the whole project first (too large: the
  server's start, 2 steps), then one server neighbourhood per focus and depth (1 · 2 · 3 · All, `ALL_STEPS` = server `MAX_DEPTH`,
  selector shared with the class graph), nodes keyed `slug:local_id`, around another project's entry only this project's records;
  leaves never show addresses, codes or names. Side panel (`GraphFrame` slot `panel`, WP-235): open state per browser and graph
  (view kind `panel`), closes the app sidebar via `setOpen(…, false)` (no cookie); records graph groups = pinned class forms
  (count query, records only when opened or hidden), filters local and applied by `filterGraph` before layout. The class graph passes `GraphView` a `panel` (`useClassPanel`: own
  classes, then one group per built-on model); it only lists and selects, hiding stays with the filters above the graph (WP-236).
- Organisation page: identifiers only as `ExternalLink` (text = host); members for admins only. Built-on URIs: snapshot
  namespace, else the server's `effective_namespace`, never built from the slug.
- Form designer: all class forms go through `FormsDraft`, saved in one `PUT`; built-on models' fields in one closed "More properties".
- Tests: the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is
  generator output (`core/tests_record_fixture.py`). Backend test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test`; exceptions in `scripts/check_rules_allow.json` only shrink.
  `core/tests_permissions_sweep.py` sends a minimal valid request to every path operation.
- Seeds: `make demo` seeds without an owner; `make badduerkheim ORCID=…`: second example, editable, owned, in `gdke`. KuR ontology and profile are byte-reproducible (Q109; relations from
  `fixtures/build/kur-relations.csv`); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses).
- Audits (`make test-audit`): one strict xfail / `it.fails` per open finding (a fix removes it).
