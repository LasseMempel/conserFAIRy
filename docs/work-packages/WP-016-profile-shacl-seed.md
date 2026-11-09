# WP-016: Profile projects and SHACL profile import

Status: review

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
