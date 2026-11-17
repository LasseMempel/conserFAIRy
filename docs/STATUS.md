# STATUS (2026-11-17)

Present tense, one page: **which rules hold and where an agent would not find them by searching**, not how things work and not
lists of classes or folders. History goes to `CHANGELOG.md`. Per package: replace the line of the area you changed; add a line only
for a new area. Over 950 words `make next` warns; the batch end compacts the file once (AGENTS.md § Batch cycle).

## Backend (`backend/`)
- Django 6, django-ninja at `/api/` (operation ids = view names), allauth headless, ORCID the only login (iD + name only).
  PostgreSQL 17 only. Every `ServiceError` has a code (ADR-0027). Private projects answer 404 to non-members; writes
  need session + CSRF.
- Projects: modes `new`/`frozen`/`continued`/`reused` (ADR-0020); namespace/URI editable until the first release; the last owner
  cannot leave. Headers live on `Project` (writes send `revision`).
- Resources: all traversal in `GraphService`; hierarchies acyclic; edits send `updated_at` (409); the type is fixed except
  datatype ↔ object property while in no release. Properties: `domain`/`range` lists, `inverseOf` stored once, a pair follows on
  edit (`PropertyRules`).
- Platform URIs (ADR-0025 B1): frozen/continued imports refuse kept platform URIs; refusals name no project.
  `LinkBuilder.resolve_uri`: same project → connected readable projects → single public match. Only own referrers block a delete.
- Releases: immutable; freeze slug and published resources. `ReleaseChain` walks the snapshots' `imports` (visited set ends
  CRMsci ↔ CRMinf; unreadable or missing releases skipped); `ReleaseChain.live` starts from the current project.
- Imports: never the network; strict per Q27 with the ADR-0029 § 1 fallbacks. New editions of frozen projects: diff by local id,
  removed → deprecated.
- Profiles: `class_forms` (one per class; word required, unique, not `new`, defaulted only on create and import, Q117) +
  `default_class`; `PUT` needs `revision`. Nesting `inline` | `list` (stored only in the child's back reference) | `reference`.
  A term field without own bindings uses its class form's `vocabulary_defaults` (`effective_fields`; not in SHACL, Q120). A
  `sh:node` to a root shape is a relation (`cfy:nesting`), never walked into. Bump `SCHEMA_VERSION` when generated schemas change.
- Records: one `Resource` per thing of any class form of the **pinned release**; structure errors block, the rest warns
  (ADR-0017); address `<word>/<id>`: follows the identifier while in no release (own referrers rewritten, foreign links
  detached; the word stays the record's), afterwards 409 `record.address_released` and `replace` (old one deprecated, `replaced_by`,
  own referrers moved; hidden from lists, search and linked lists), all in `RecordMoves`; writes and re-pin lock the `Project` row (ADR-0024). Every write rewrites
  its `ResourceLink` rows and its parents' linked-list issues (`RecordLinks`). Names only via `RecordNames` (computed, never
  stored). `/api/records/search` starts every group from `visible_projects`, ≤ 50 projects and 20 hits per group, own anonymous throttle; picks from
  other projects are stored `{uri, label}`, the label never refreshed. `sameAs`/`seeAlso` are top-level record keys outside the
  fields (`LINK_KEYS`). Connections (`GraphService.incoming`): rows of other `visible_projects` to the entry or, unresolved, to
  its URI (other projects' record URIs never resolve yet, Q127).
- Vocabulary sources: other projects see only released concepts (Q81).
- Settings: `URL_PREFIX` → script name, static URL, cookie paths; placeholder `SECRET_KEY` refused when `DEBUG` is off. Limits in
  `core/api/throttles.py`; project-wide report and export are cached only after the permission check.

## Frontend (`frontend/`)
- Path prefix from `URL_PREFIX` at build time; absolute paths outside the router via `lib/paths.ts`. `fetch(` outside `src/api/`
  fails tests; the committed `openapi/app.json` is checked by `make api-check`.
- ESLint rejects raw HTML and hardcoded UI text in `src/components/`. Editable copies keep their base version (ADR-0024).
- UX (ADR-0023): glossary, `PageHeader` (one primary action), `TechnicalDetails`; tier-1 tests assert no IRIs/CURIEs/CRM codes.
- Themes: tokens in `src/themes/*.css` per `VITE_THEME` build; contrast test per theme × mode.
- Ontology editor: properties are written by value type (`lib/value-types.ts`), never by OWL type; term classes are recognised
  inside the project only. CRM hints (`OntologyChecks`) only when the chain holds the CRM release (by ontology IRI); any
  `cidoc-crm.org` ancestor counts. `nodeHeight` (`lib/graph-layout.ts`) and `class-node.tsx` change together ("+ value" via
  `hasValueButton`). What the graph leaves out (no longer in use, built-on classes) is `GraphFilter`; the switches are
  `useOntologyFilters` (class views and property table share one setting).
- Resource editor: context comes from `EditorProvider` (`useEditor()` throws outside; tests use `renderInEditor`); a per-entry
  override is a nested `FieldScope`, never a prop.
- Record pages: `records/new[/<word>]` pass `isNew` to `RecordPage` (under the router's catch-all, `*` would read as an
  address). "+ add" = `records/new/<word>?link=<back>&to=<address>`, applied only where `back` is a reference of that class form
  (`linkPreset`). *Pick existing*: an own hit is stored `{ref}` (`addressUnder`), others `{uri, label}` (UI language, Q125), a
  hand-typed address `{uri}` only after `safeHttpUrl`. `sameAs`/`seeAlso` are rendered by `RecordForm` (`SameAsSection`), never as
  class form fields; every record save refetches all connections. A save follows the returned address (`useRecordAddress`);
  "Keep the old address" finds the identifier by `normaliseId` (`lib/record-address.ts`, mirrors `RecordAddress.normalise`:
  change both together, until WP-169); replaced records are read-only.
- Form designer: all class forms go through `FormsDraft`, saved in one `PUT`; *linked list* (top-level relations only)
  adds/removes the child's back reference. UI words: class form = "page", group = "chapter", section = "part".
  `lib/record-keys.ts` mirrors `ProfileTree` keys: change both together.
- Tests: the generated SDK is automocked (`vi.mock("@/api/app/sdk.gen")`, no factory); `src/test/fixtures/record-schemas.json` is
  generator output (`core/tests_record_fixture.py`). Backend: shared fixtures in `core/conftest.py`, test data in `core/testing/`;
  test modules never import from each other.

## Repo
- Hardening: the entrypoint runs `check --deploy`; CSP in `frontend/nginx.conf.template` (`'unsafe-eval'` until WP-109);
  `/admin/` only from the LEIZA VPN (Q3).
- Rule checks: `scripts/check_rules.py` runs first in `make test`; exceptions in `scripts/check_rules_allow.json` only shrink.
  `make format` before committing; the reformat commit is in `.git-blame-ignore-revs`. `core/tests_permissions_sweep.py` sends a
  minimal valid request to every `{slug}` operation.
- CI: `ci.yml` (`make test`, not for docs-only), `roadmap.yml` (`make next`), `release.yml` (tag `v*.*.*` → ghcr.io).
- Seeds: `make demo` = `seed_cidoc`, thesaurus, KuR data model and form, invented example; no owner. Thesaurus and CRM never
  edited; KuR ontology and profile regenerated by `fixtures/build/build.py` (pages from the `mode` column, byte-reproducible,
  Q109); `fixtures/examples/` follows the app (`{"ref": "#key"}` for generated addresses). Foreign seeds keep their namespaces.
- Audit 2026-11: each finding is a roadmap row or an open question; one strict xfail / `it.fails` per open finding in
  `core/tests_audit.py` and `src/test/audit.test.tsx`; a fix removes the marker.
