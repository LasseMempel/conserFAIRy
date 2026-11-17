# WP-142: SHACL per class form

Status: done

Tier: strong +review   ·   Depends on: WP-134, WP-148, WP-155   ·   Size: M (one commit series)

## Goal
A SHACL profile file holds several class forms and their relation modes, and the app reads back what it writes: one
`cfy:rootShape` per class form, a link between two root shapes is a relation with its mode (`cfy:nesting`), linked lists included
(ADR-0028 § 3, 10; Q116). Split from the roadmap row: the KuR generator and reseed are WP-161.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3, § 10; `docs/import-formats.md` § SHACL profile;
`docs/open-questions.md` § Q116; `backend/core/services/importers/shacl.py` (`map`, `_walk`, `_naming`);
`backend/core/services/importers/shacl_fields.py` (nesting branch, lines ~100–125); `backend/core/services/exporters/shacl.py`
(`write`, `_node_shape`); `backend/core/services/profile_tree.py` (`ProfileTree`, list fields); `backend/core/tests_audit.py`
(`test_mandatory_linked_list_is_missing_in_both_reports`).

## Seams
- Profile import (`ProfileImporter`, dry run and real): `tests_profile_import*.py`; edition import of profiles if it reads
  `class_forms` (`importers/edition.py`): `tests_editions.py`.
- SHACL export → record validation report (`record_export.py` / SHACL report uses the writer): a mandatory linked list without
  children is now a SHACL result too; the audit xfail is removed (`tests_audit.py`).
- Profile `ui:lists` and back references (WP-156): an imported *linked list* gets the child's back reference as the designer makes
  it; `tests_profile_schema.py`.
- Round trip: export → import of a profile with three class forms (part of, linked list, pick existing) gives equal `class_forms`
  (order-insensitive); `tests_profile_roundtrip.py` (new or extend the existing round-trip test).

## Tasks
1. Format (`docs/import-formats.md` § SHACL profile): several `cfy:rootShape`; `cfy:defaultShape` names the default class form
   (absent with one root: that one); a property shape whose `sh:node` is another root shape is a relation with `cfy:nesting`
   `cfy:list` | `cfy:reference` (absent: `cfy:reference`); `sh:node` to a named shape that is no root shape stays *part of* (inline,
   as today). A linked list is written on the parent's property shape (`cfy:nesting cfy:list`, `sh:minCount` from its obligation)
   and on the child's back-reference shape.
2. Importer: one class form per root shape (word, identifier field per shape, as `_naming`); errors keep their codes; refuse two root
   shapes with the same `sh:targetClass` (`shacl.class_twice`) and a `cfy:list` relation without the child's back reference
   (`shacl.list_without_back`); the report counts class forms and relations per mode.
3. Exporter: `cfy:defaultShape`, relation modes, linked-list property shapes (Q116); `ProfileTree` gets list fields for the writer only
   (no record key, D11 of WP-148 stays).
4. Remove the audit xfail marker; the test passes.
5. Q116 to `docs/archive/decided-questions.md`; `docs/STATUS.md` (Profiles line: SHACL), `CHANGELOG.md`.

## Acceptance criteria
- Exporting a profile with an object class form (default), an intervention class form as linked list and a person class form as
  pick existing, then importing the file, gives the same three class forms and modes.
- A file with two root shapes for one class is refused with `shacl.class_twice`; one with today's single root shape imports as before.
- `test_mandatory_linked_list_is_missing_in_both_reports` passes without xfail.

## Tests required
pytest: round trip with all three modes, default shape, refusals (class twice, list without back reference), single-root file
unchanged, SHACL report for a mandatory linked list; import dry run equals real import on a multi-root file.

## Out of scope
KuR generator, seeds and example data (WP-161); mode guessing for foreign files without `cfy:nesting` (D1).

## Review focus
Parser limits per root shape (`MAX_VISITS` is shared by all root shapes, not reset per shape); cycles between root shapes (a
relation to another root never walks into it).

## Decisions
- D1: Where the KuR mode rules of ADR-0028 § 10 live (identifier/name property → *pick existing*, repeatable activities of a
  bundling class → *linked list*). **Recommendation: in the generator (WP-161)**, which writes explicit `cfy:nesting`; the importer
  only reads what the file says (deterministic, no guessing for foreign files). Alternative: the importer applies the rules to
  `sh:node` links without `cfy:nesting` (helps foreign files, but the same file imports differently once the ontology changes).
- D2: `sh:node` to another root shape without `cfy:nesting`. **Recommendation: *pick existing*** (the target has its own class form).

- Approved by the human 2026-11-16 ("Go!", all as recommended). D1: the mode rules live in the generator (WP-161); the importer reads `cfy:nesting` only. D2: *pick existing*.

## Human steps
none

## Result
- Importer: one class form per root shape (`_roots`, `_default`, `_form`, `_check_lists`); `MAX_VISITS` stays one budget for the
  whole file; a `sh:node` to a root shape is a relation (`ShaclFields._relation`), never walked. Codes `shacl.class_twice`,
  `shacl.list_without_back`, plus `shacl.default_missing` (several root shapes need `cfy:defaultShape`; not named in the package,
  added because RDF has no order to pick a default from). Groups are file-wide: each form gets the groups its fields use, the
  default form also unused ones.
- Exporter: `cfy:defaultShape`, `sh:node` + `cfy:nesting` for relations to a class form, linked lists from `ProfileTree.list_root`
  (no record keys). `has_back_reference` (profile_tree) is shared by `ProfileContent` and the importer.
- Record report: the single-record export adds the children's back references (typed), else a parent with children got a false
  result; validation shapes drop `sh:node` links to root shapes. Pointer of a list result = its list key.
- Import canonicalises a reference's step class equal to its target (was lossy before too).
- Tests: `tests_profile_roundtrip.py` (new); the WP-134 "import of several refused" test removed; `test_cycles_become_references`
  now uses a section cycle, a link back to the root shape is a relation.

## Review
2026-11-16, Claude Opus 5.5 (batch review Things 1, diff `reviewed..HEAD`).
- Scope, criteria: round trip with all three modes, default shape, `shacl.class_twice`, `shacl.list_without_back`,
  `shacl.default_missing` (named in the Result), single-root file, dry run = real import, linked child in the record report
  (`core/tests_profile_roundtrip.py`); the audit xfail is gone (`tests_audit.py`).
- Review focus: `MAX_VISITS` is counted in `_property_shape` and never reset in `_form`, so all root shapes share one budget; a
  `sh:node` to a root shape returns from `ShaclFields._relation` before `_section`, so no root shape is walked from another (self
  relations included). Root shapes without property shapes cost no visits but are bounded by the upload size and by
  `MAX_CLASS_FORMS` in `ProfileService.validate` before anything is stored. No network access added (rdflib graph only).
- Seams looked at: `has_back_reference` (now shared by `ProfileContent` and the importer), `ProfileTree.list_root` (readers: SHACL
  writer, `RecordRdfWriter` origins, `RecordExportService._report_items`; record keys unchanged, `lists` unchanged),
  `RecordExportService._linked` (`GraphService.linked`, same project only), `ProfileImportService` (reads `class_forms` after the map).
- Verdict: **pass**.
