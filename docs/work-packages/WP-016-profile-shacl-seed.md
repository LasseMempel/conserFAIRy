# WP-016: Profile projects and SHACL profile import

Status: draft

Tier: strong+review (file parser)   ·   Depends on: WP-015   ·   Size: L (split: model + API, then importer)

## Goal
Profiles are projects of kind `profile` that reference an ontology release, can be derived from other profiles and pinned by documentation projects.
A SHACL profile file is imported into a profile project; the KuR profile is installed from `fixtures/seeds/kur-shapes.ttl`.

## Read first
`docs/adr/0019-*.md`, `docs/adr/0010-*.md`; `docs/domain-model.md` § Profiles and records, § Roles and permissions;
`docs/import-formats.md` § SHACL profile; `backend/core/services/importers/` (base class from WP-014/015), `backend/core/services/releases.py`.

## Tasks
1. Model `Profile` (one-to-one with a `profile` project) and `Project.pinned_profile_release`. Pydantic schema `ProfileField`; `fields`/`groups` validated on write.
2. `core/services/profiles.py: ProfileService`: create (with ontology release), update fields/groups (draft projects only), derive (new profile project
   from a profile release, creator = owner), pin (documentation project → profile release; public released profiles pinnable by any logged-in user).
   Release snapshots of profile projects contain `fields` and `groups`.
3. `core/services/importers/shacl.py: ShaclProfileImporter`: reads the header (`cfy:Profile`, `cfy:ontology` → ontology project + its latest release,
   `cfy:rootShape`), walks node shapes from the root (`sh:node` → inline up to depth 3, `sh:class` alone → reference, cycle guard), maps each property
   shape per `docs/import-formats.md`; `import_report` lists unsupported constructs with location, paths whose property is not in the ontology
   (allowed: imported/CRM terms), bindings whose scheme has no vocabulary source.
4. API under `/api/projects/{slug}/profile` (get, update, derive, pin) and `POST /api/projects/import/profile` (multipart).
5. Command `seed_profile <shapes.ttl> --slug <slug>`.

## Acceptance criteria
- With the regenerated seeds, `seed_profile fixtures/seeds/kur-shapes.ttl --slug kur-standard` creates a profile project with root `kur:Dokumentation`,
  sections as fields on the kur sub-properties, obligations from `cfy:obligation`, and an empty "unsupported" list.
- The current (not yet regenerated) shapes file imports best effort and the report lists the qualified value shapes and inverse paths.
- Derive creates an editable copy; pinning a private profile of another user returns 404.

## Tests required
Mapping unit tests per construct (small shape fixtures), KuR snapshot test, permission tests (derive, pin, update).

## Out of scope
JSON Schema and SHACL export (WP-017), profile editor UI (WP-022).

## Review focus
Recursion limits and cycle handling in the shape walk; parser network isolation; pin/derive permissions.

## Open for preparation (Q28)
Relax the field `path` (domain model § Profiles and records): a step is `{property, inverse, class}`; read the format of
`docs/import-formats.md § SHACL profile` (fields, intermediate steps, qualified steps), which the regenerated `kur-shapes.ttl` already follows
(header, obligation, order, groups, 4 bindings from `fixtures/build/kur-bindings.csv`). Update the acceptance criteria accordingly; Q32 open.

## Human steps
Regenerate the seeds per `docs/import-formats.md § Changes needed in the current seeds` and check the snapshot for plausibility.
