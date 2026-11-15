# WP-152: Backend splits after the reformat

Status: done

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
- Task 1: `core/schemas/profile_api.py` (122 lines) holds `ReleaseRef` … `OntologyMoveOut`; `core/api/profiles.py` is the only
  importer and now imports from it; `profiles.py` 195 lines.
- Task 2: base class chosen (no caller moves; `bulk_create` has ~20 callers incl. tests). `ResourceGuards`
  (`services/resource_guards.py`, 103 lines) has `__init__`, `get`, `describe`, `validate`, `_locked`, `_local_resolver`,
  `_lock_project`, `_bump_revision`, `_require_resources`, `_require_writable`, `_foreign` and `_label`; `ResourceService`
  (282 lines) keeps the writes, `clean_batch` and `bulk_create`.
- Task 3: mixin `HeaderReads` (`importers/mapping_header.py`, 85 lines) with `VANN`, `MAX_LISTED`, `RIGHTS_WARNING`;
  `mapping.py` 238 lines. `skos.py` and `owl.py` import `VANN` from the new module; `MAX_LISTED` is still imported from
  `mapping.py` by its readers (it is used there too).
- Task 4: `ClassLists(mapper)` (`importers/owl_lists.py`, with `CLASS_LISTS`); `_class_lists` became `ClassLists.read`;
  `owl.py` 236 lines.
- Task 5: `ShaclFields(mapper)` (`importers/shacl_fields.py`, 158 lines) with `CFY`, `DASH`, `EDITORS`, `OBLIGATIONS`,
  `DATATYPE_KIND`, `MAX_SECTION_DEPTH`; `_field` became `ShaclFields.field`; `shacl.py` 196 lines.
  `exporters/shacl.py` and `record_export.py` import the namespaces from the new module.
- Task 6: `run` → `_require_same_subject` (run 41 lines).
- Moved code is unchanged apart from `self.` → `self.mapper.` in the two helper classes. Those helpers call private methods of
  their mapper (`_walk`, `_int`, `_lang_map`, `_unsupported`, `_location`); renaming them was out of scope.
- Tests: 1643 collected before and after; targeted modules (importers, editions, profiles, resources, exports, records, seeds,
  audit, permissions sweep) 1258 passed, 12 xfailed; `ruff check`, `ruff format --check`, `check_rules.py`, `make api-check`
  (no diff) pass.

## Review
2026-11-15, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD`.
- Moves compared line by line (removed vs. added lines per commit, `self.mapper.` normalised to `self.`): apart from imports,
  docstrings, the base-class/helper headers and formatter line breaks, every moved line reappears unchanged.
- `edition.py::_require_same_subject`: the check is byte-identical and still runs before `_version`/`refuse_platform_uris`.
- Importer safety (size limit, no network) lives in `RdfReader` (`rdf.py`), not touched.
- Seams looked at: `core/api/profiles.py` (only importer of `profile_api`); all `from core.schemas.profiles import` readers
  (content models only); `exporters/shacl.py`, `record_export.py`, `skos.py`, `owl.py` (namespace imports re-pointed, no old-path
  import left); `rg` for `_class_lists|_union|_rdf_list|_obligation|_value_kind|_section|_binding|_options|_field` finds callers only
  inside the helpers (the exporter's same-named methods are its own); `ResourceService` locks (`_lock_project`, `_bump_revision`)
  moved unchanged, so the write paths keep their row lock and revision compare.
- Check 12: the SHACL importer and exporters changed only by moves/imports, no new construct; no matrix row needed.
- Findings: none. Verdict: **pass**.
