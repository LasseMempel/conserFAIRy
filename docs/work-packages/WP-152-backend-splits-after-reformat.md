# WP-152: Backend splits after the reformat

Status: ready

Tier: cheap+review   ·   Depends on: WP-149   ·   Size: M (mostly moved code)

## Goal
The backend files that the WP-149 reformat pushed over the WP-084 limits are split along existing seams, and their entries leave
`scripts/check_rules_allow.json`. No behaviour changes.

## Read first
`scripts/check_rules_allow.json` (entries naming WP-152); `backend/core/schemas/profiles.py`; `backend/core/services/resources.py`
(`ResourceService`); `backend/core/services/importers/mapping.py` (`RdfMapper`); `backend/core/services/importers/owl.py`
(`OwlMapper`); `backend/core/services/importers/shacl.py` (`ShaclProfileMapper`); `backend/core/services/importers/edition.py` (`run`).

## Seams
- Importers (`ontology.py`, `profile.py`, `skos.py`, `rdf.py`) use `RdfMapper` and the mappers: imports are re-pointed, the classes
  keep their names and public methods; covered by the importer tests (`tests_import*.py`, `tests_shacl*.py`).
- `core/api/` and `services/profiles.py` import profile schemas: a new module is re-exported nowhere; every importer is changed to the
  new path (no `from … import *`, no re-export shim). Covered by `make api-check` (schema names and OpenAPI unchanged).
- `ResourceService` callers (API, imports, `ontology_reuse`, seeds): public methods stay on the class; covered by `tests_resources*.py`.

## Tasks
1. `schemas/profiles.py` (310): request/response schemas of the profile API (`ProfileOut` … `OntologyMoveOut`) into
   `schemas/profile_api.py`; content models (`ProfileContent`, `ProfileField`, …) stay.
2. `services/resources.py` (355): the batch path (`clean_batch`, `bulk_create`) into a `ResourceBatch` class in
   `services/resource_batch.py`, or the lock/guard helpers into a base class — whichever leaves both files under 300 with the
   fewest moved callers (implementer's choice, named in Result).
3. `importers/mapping.py` (309): version and header readers (`version`, `version_iri`, `_version_from_iri`, `detected_namespace`,
   `license_report`, `common_report`) into a mixin or helper class in `importers/mapping_header.py` used by `RdfMapper`.
4. `importers/owl.py` (303): class-list and RDF-list parsing (`_class_lists`, `_union`, `_rdf_list`) into a helper class.
5. `importers/shacl.py` (332): field building (`_field`, `_obligation`, `_value_kind`, `_section`, `_binding`, `_options`) into a
   helper class in `importers/shacl_fields.py`.
6. `importers/edition.py::run` (52 lines): extract one step into a method.
7. Remove the WP-152 entries from the allow-list; `CHANGELOG.md`. No STATUS line (no rule changes).

## Acceptance criteria
- `python3 scripts/check_rules.py` passes with no allow-list entry naming WP-152.
- Same number of backend tests before and after, all passing; `ruff check .` and `ruff format --check .` pass; `make api-check`
  shows no diff.

## Tests required
None new (pure moves); the existing tests of the changed modules and their readers are the targeted tests.

## Out of scope
Renaming public methods, changing error codes, any logic change; frontend splits (WP-153, WP-154).

## Review focus
Moved code is byte-identical apart from `self` → helper access; no check in the importers (size limit, no network) lost on the way.

## Decisions
None open (split decided in WP-149 D1, human, 2026-11-15).

## Human steps
None.

## Result

## Review
