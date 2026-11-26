# STATUS (2026-11-26)

Present tense, one page: **rules an agent would not find by searching**. History goes to `CHANGELOG.md`.
Per package: replace your area's line; add one only for a new area. Over 1000 words the batch end compacts once (AGENTS.md).

## Backend (`backend/`)
- Operation ids = view names; ORCID the only login (iD + name only). Private projects answer 404 to non-members; writes need
  session + CSRF.
- Projects: namespace/URI editable until the first release, never so that kept own URIs turn foreign; a last owner cannot
  leave; header writes send `revision`. `origin` is provenance: only `frozen` changes behaviour (read-only). `ProjectOut.owners`
  (personal projects only, `ProjectService.owners`, prefetched in the list) is shown with ORCID links only where data models are
  picked (Based on, release picker).
- Resources: hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. `inverseOf` stored once, a pair follows on edit (`PropertyRules`).
  `LinkInheritance` moves own `{ref}` links of active entries to an internal `replaced_by` (ADR-0031).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs. Own = inside the effective namespace
  (`UriBuilder.owns`; writes, OWL export and the browser's `isForeign` share the rule, ADR-0032), everything else foreign and
  read-only. Every editable ontology may build on releases of others.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match; another project's URI resolves
  only within its latest release, except records of a readable documentation project. Only own referrers block a delete.
- Releases: immutable; freeze published resources. `ReleaseChain` walks the snapshots' `imports` (cycles end;
  unreadable releases skipped); `.live` starts from the current project.
- Imports: strict per Q27 (ADR-0029 § 1 fallbacks). Frozen new editions: diff by local id, removed → deprecated.
- Profiles: `class_forms` (one per class, named by it, ADR-0031 § 3) + `default_class`; `PUT` needs `revision`. Nesting `inline` |
  `list` (stored only in the child's back reference) | `reference`. A term field without own bindings uses its class form's
  `vocabulary_defaults` (not in SHACL, Q120). A `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); issues and SHACL results share two levels, `violation` | `warning` (counts and value rules in separate shapes,
  also in the KuR seed, `docs/import-formats.md`). Deprecated records are read-only and hidden from lists and search; writes and re-pin lock the `Project` row
  (ADR-0024); every write rewrites its `ResourceLink` rows. Names only via `RecordNames` (never stored). `/api/records/search` and
  connections start from `visible_projects`. `sameAs`/`seeAlso` are top-level keys outside the fields (`LINK_KEYS`). Validator and
  RDF writer read values only through `record_values.py`, so both agree on empty and ill-typed values.
- Vocabulary sources: other projects see only released concepts.
- Organisations (ADR-0026): created only by `manage.py create_organisation`; segments and project slugs are reserved against each
  other. Permissions never read `source`. Platform URI lookups go by (segment, slug). Organisation roles grant nothing in projects;
  only losing the last member owner makes the admins owners (`FallbackOwners`); lock project → organisation.
- Settings: `URL_PREFIX` → script name, static URL, cookie paths. Caches are read only after the permission check.
- Exports: every RDF writer sits on `exporters/output.py`; entries come from live rows or a snapshot (`ProjectContent`), so a
  release export is its snapshot. Downloads `/rdf` and `/releases/{v}/rdf`: the kind picks the download (`project_rdf.DOWNLOADS`),
  the download its `FORMATS` (else 422 `export.wrong_kind`). One entry: `resources/item/rdf?id=` and `records/{id}/rdf` (also per
  release), never cached, shown only in `TechnicalDetails`. CSV cells via `csv_cell`. OWL: foreign = outside the namespace
  (`UriBuilder.is_own`); `owl:imports` only of readable built-on releases (`BuiltOn`, in the cache key).
- Resolver (WP-038): `id/<path>` (plain Django view; nginx forwards `/id/`) reads URIs only through
  `UriBuilder.split` and answers 303 (`Vary: Accept`) to `FRONTEND_BASE_URL` + the app page or the latest release's RDF (a version
  IRI: its release); unknown, private, unreleased and foreign-namespace URIs the same plain 404. Targets are built from DB rows only.
- Data format (Q168): own JSON for every kind.

## Frontend (`frontend/`)
- Path prefix (`URL_PREFIX`) and theme (`VITE_THEME`, one build per theme) at build time; absolute paths outside the router via
  `lib/paths.ts`. `fetch(` outside `src/api/` fails tests; the committed `openapi/app.json` is checked by `make api-check`.
  ESLint rejects raw HTML and hardcoded UI text.
- Ontology editor: properties are written by value type (`lib/value-types.ts`), never by OWL type; term classes are recognised
  inside the project only. `nodeHeight` (`lib/graph-layout.ts`) and `class-node.tsx` change together (dagre gets real sizes).
  Graph node `kind`s: token (`--graph-*`, contrast-tested) plus icon or dashed border. `components/graph/` imports no domain code;
  focus is local state, the selection `?item=`. Entry actions: one list (`useEntryActions`). Parents are set only through "Based on"
  (`BasedOnField`): this model, built-on releases, then other readable models (only when `mayBuildOn`: not frozen); a pick from another model
  adds it (`POST /imports`, after a confirmation), so the value is always `{ref}`.
- Resource editor: context from `EditorProvider` (tests: `renderInEditor`); a per-entry override is a nested `FieldScope`.
- Record pages: "+ add" = `records/new?class=<IRI>&link=<back>&to=<address>`, applied only where `back` is a reference of that
  class form. *Pick existing*: own hit `{ref}`, others `{uri, label}` (label never refreshed, Q125), typed address `{uri}` after
  `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm`, never as class form fields; a save refetches all connections.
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
  profile are byte-reproducible (Q109); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses). KuR form `0.4`
  (object as hub): every relation is an own KuR property of `fixtures/build/kur-relations.csv` (event → object, WP-182).
- Audits (`make test-audit`): one strict xfail / `it.fails` per open finding (a fix removes it).
