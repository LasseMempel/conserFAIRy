# STATUS (2026-11-26)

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
  browser `isAbsoluteId`; cases: `frontend/src/test/fixtures/local-ids.json`). Namespaces take any scheme
  (`schemas.fields.Address`, Q182); one ending with `:` derives no project URI, so the project stores one (`_require_uri`).
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable; freeze published resources. `ReleaseChain` walks snapshot `imports` (cycles end, unreadable
  skipped; `.live` from the current project). Vocabulary sources show other projects only released concepts.
- Imports: strict per Q27 (ADR-0029 § 1 fallbacks). Frozen new editions: diff by local id, removed → deprecated. `continued`
  vocabularies and data models choose `addresses`: `conserfairy` mints notations for entries inside the file's namespace before
  storing (`AddressMove`), old URIs become matches; old → new only after the real import (a dry run mints others). File codes
  stay as `data.notation` (moved entries too unless `codes=conserfairy`), unique per project, fixed, skipped by minting (`FileCodes`).
- Profiles: `class_forms` (one per class, named by it, ADR-0031 § 3) + `default_class`; `PUT` needs `revision`. Nesting `inline` |
  `list` (stored only in the child's back reference) | `reference`. A term field without own bindings uses its class form's
  `vocabulary_defaults` (not in SHACL, Q120). A `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); issues and SHACL results share `violation` | `warning`. Deprecated records are read-only, hidden from lists and search; writes and re-pin lock the `Project` row
  (ADR-0024) and rewrite their `ResourceLink` rows. Names only via `RecordNames` (never stored). `/api/records/search` and
  connections start from `visible_projects`. `sameAs`/`seeAlso` are top-level keys outside the fields (`LINK_KEYS`). Validator and
  RDF writer read values only through `record_values.py`.
- Graph (WP-042): `GET projects/{slug}/graph?id=&depth=` is one rule for every kind: every `ResourceLink` row, both directions,
  own active entries expanded, everything else an outer node; incoming rows only from `visible_projects`; an unreadable target is a
  nameless address; an unresolved address is named by its single readable entry (`NeighbourhoodService.entries_at`).
- Organisations (ADR-0026): created only by `manage.py create_organisation`; segments and project slugs are reserved against each
  other. Permissions never read `source`. Organisation roles grant nothing in projects;
  only losing the last member owner makes the admins owners (`FallbackOwners`); lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Caches are read only after the permission check.
- Exports: own JSON data format for every kind (Q168); every RDF writer sits on `exporters/output.py`; entries come from live rows or a
  release snapshot (`ProjectContent`). Downloads `/rdf`, `/releases/{v}/rdf`: kind → download (`project_rdf.DOWNLOADS`) →
  its `FORMATS` (else 422). One entry: `resources/item/rdf?id=` and `records/{id}/rdf` (also per
  release), never cached, shown only in `TechnicalDetails`. OWL: `owl:imports` only of readable built-on releases (`BuiltOn`, in the cache key).
- Resolver (WP-038): `id/<path>` (Django view; nginx forwards `/id/`) reads URIs only via
  `UriBuilder.split`, answers 303 (`Vary: Accept`) to `FRONTEND_BASE_URL` + the app page or the latest release's RDF (a version
  IRI: its release); unknown, private, unreleased and foreign URIs the same plain 404; targets only from DB rows.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; the committed `openapi/app.json` is checked by `make api-check`.
  ESLint rejects raw HTML and hardcoded UI text.
- Ontology editor: properties are written by value type (`lib/value-types.ts`); term classes are recognised
  inside the project only. `nodeHeight` (`lib/graph-layout.ts`) and `class-node.tsx` change together.
  `components/graph/` imports no domain code;
  focus is local state, the selection `?item=`. Classes and properties pages show graph or table (`OntologyViews`, view kind
  `model`, one choice per data model, graph first). Entry actions: one list (`useEntryActions`). Parents are set only through "Based on"
  (`BasedOnField`): this model, built-on releases, then other readable models; a pick from another model
  adds it (`POST /imports`, after a confirmation), so the value is always `{ref}`.
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); a per-entry override is a nested `FieldScope`.
- Record pages: "+ add" = `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that
  class form. *Pick existing*: own hit `{ref}`, others `{uri, label}` (label never refreshed, Q125), typed address `{uri}` after
  `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; a save refetches all connections
  and graphs. Records page: table or graph (view kind `records`, table first); the graph fetches one neighbourhood per focus
  (`useEntryGraphFocus`), nodes keyed `slug:local_id` (`lib/entry-graph.ts`), around another project's entry only this
  project's records; leaves = the focus's plain values (never addresses, codes, names), at most 12.
- Organisation page: identifiers only as `ExternalLink` (text = host); members for admins only. `components/members/` serves
  projects and organisations (`MemberScope`). Built-on URIs: snapshot namespace, else the server's `effective_namespace`, never built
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
  profile are byte-reproducible (Q109); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses). KuR relations: own KuR properties from
  `fixtures/build/kur-relations.csv`.
- Audits (`make test-audit`): one strict xfail / `it.fails` per open finding (a fix removes it).
