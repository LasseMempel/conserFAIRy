# WP-016: Profile projects and SHACL profile import

Status: done

Tier: strong+review (file parser)   ·   Depends on: WP-015   ·   Size: L (two commit series: model + service + API, then importer + seed)

## Goal
Profiles are projects of kind `profile` that reference an ontology release, can be derived from other profiles and pinned by documentation projects.
A SHACL profile file is imported into a profile project; the KuR profile is installed from `fixtures/seeds/kur-shapes.ttl`.

## Read first
`docs/adr/0019-*.md`, `docs/adr/0010-*.md`, `docs/adr/0021-*.md`, `docs/adr/0022-*.md`; `docs/open-questions.md` Q33; `docs/domain-model.md` § Profiles and records, § Roles and permissions;
`docs/import-formats.md` § SHACL profile; `backend/core/services/importers/` (`mapping.py`, `base.py`, `ontology.py`), `backend/core/services/releases.py`,
`backend/core/services/sources/service.py`.

## Tasks
1. Model `Profile` (one-to-one with a `profile` project) and `Project.pinned_profile_release`. Pydantic schemas `ProfileField`, `PathStep`
   (`{property, inverse, class}`), `Binding`, `ProfileGroup`; `fields`/`groups` validated on write. Field identity = its path of steps.
2. `core/services/profiles.py: ProfileService`: create (with ontology release), update fields/groups (not frozen, not released state),
   derive (new profile project from a profile release, creator = owner, `derived_from`), pin (documentation project → profile release;
   public released profiles pinnable by any logged-in user, private ones only by their members). Release snapshots of profile projects
   contain `fields` and `groups`. Bindings resolve their source by scheme URI at use time (`VocabularySourceService`), see decision D3.
3. `core/services/importers/shacl.py: ShaclProfileImporter` on the importer base (`RdfMapper`/`ProjectImportService`): header (`cfy:Profile`,
   `cfy:ontology` → visible ontology project with that IRI + its latest release, `cfy:rootShape`), walk from the root shape: named node shape via
   `sh:node` = inline section (safety cap 10 levels, ADR-0022; deeper or cyclic → listed in the report and treated as reference), intermediate steps (no `sh:name`),
   qualified steps, inverse steps; map each field per `docs/import-formats.md` (value kind, obligation, cardinality, order, group, widget, `sh:in`,
   `cfy:binding`). `import_report`: counts, unsupported constructs with location, paths whose property is not in the ontology (allowed for
   imported/CRM terms), bindings whose scheme has no source visible to the importer.
4. API under `/api/projects/{slug}/profile` (get, update, derive, pin) and `POST /api/projects/import/profile` (multipart, `mode` `frozen`|`continued`).
5. Command `seed_profile <shapes.ttl> --slug <slug>` (public, frozen, base release).

## Acceptance criteria
- After `seed_ontology … --slug kur` and `seed_vocabulary … --slug conservationthesaurus`, `seed_profile fixtures/seeds/kur-shapes.ttl --slug kur-standard`
  creates a public frozen profile project with base release `0.1`, root `kur:Dokumentation`, 4 groups, the sections as inline fields, obligations
  from `cfy:obligation`, 4 bindings whose scheme resolves to the thesaurus source, and an empty "unsupported" list.
- Small fixtures cover each construct; `sh:or`, sequence paths and SPARQL constraints are reported as unsupported with their location.
- A missing or invisible ontology rejects the import with a clear message; a private ontology of another user is not revealed.
- Derive creates an editable copy; pinning a private profile of another user returns 404.

## Tests required
Mapping unit tests per construct (small shape fixtures), KuR snapshot test, parser security cases as in WP-014/015, permission tests (derive, pin, update, import).

## Out of scope
JSON Schema and SHACL export (WP-017), profile editor UI (WP-022), binding overrides (WP-064).

## Review focus
Recursion limits and cycle handling in the shape walk; parser network isolation; pin/derive permissions.

## Human steps
None (seeds regenerated 2026-11-09).

## Review
2026-11-09 · Claude Opus 5.5 (batch WP-015, WP-016; diff since `reviewed`, incl. WP-017/018 and the WP-017 importer fixes; `docs/review-checklist.md`) · `make test` green.

1. **Fixed** — `backend/core/services/importers/shacl.py:72`: the cycle guard and the depth cap only covered named sections. Inner shapes that
   are blank nodes (`_:a sh:path … ; sh:node _:n . _:n sh:property _:a`) recursed without limit: the upload ended in an uncaught
   `RecursionError` (500). `_walk` now rejects paths longer than `MAX_STEPS` (30, the limit `ProfileContent` already applies on store),
   which also ends blank-node cycles. Test: `test_blank_node_cycle_is_rejected` (fails on the old code).
2. **Fixed** — `backend/core/services/importers/shacl.py:84`: without a cycle, shared named sections are copied once per field that uses them,
   so a small file grows as fan-out^depth (3 fields × 8 levels: 1.5 s; 4 × 10: over 2 min and about 1 M fields in memory). Any logged-in
   user could start this, and `MAX_FIELDS` was only checked after the walk. The walk now has a budget of `MAX_VISITS = 5 × MAX_FIELDS`
   property shapes (the KuR seed needs 177) and rejects the file when the budget is used up. Test: `test_shared_sections_have_a_work_budget`
   (fails on the old code). The limit value is a reviewer choice; see Q36.
3. Note (no change) — network isolation: the profile importer uses the shared `RdfReader`; the profile tests run with sockets blocked
   (`no_network`, autouse) and cover remote JSON-LD contexts and an RDF/XML entity bomb.
4. Note (no change) — pin/derive: `derive` needs a logged-in user who can see the source (private profiles of others: 404), the user becomes
   owner, the copy is private and `new`; `pin` loads the profile through `ProjectService.get` (404 for private profiles of others) and needs
   `can_manage` on the documentation project. The spec does not say which documentation role may pin; owner-only is the stricter
   reading → Q36. A profile derived from a public profile keeps referencing that profile's ontology release even if the ontology project is
   private to its owners (only slug and version are shown, which the source release already shows).
5. Note (no change) — ontology rule (Q33-D5): an invisible ontology and a missing one give the same message; tested.

Verdict: **pass** (findings 1 and 2 fixed in this review).
