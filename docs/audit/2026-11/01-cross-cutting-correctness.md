# Audit 2026-11 · Task 1: cross-cutting correctness

Scope: the seams earlier per-batch reviews could not see. Method: read every service, router and the frontend state code, then
prove or discard each suspicion with an experiment. Every finding below has a reproducing test (strict `xfail` in
`backend/core/tests_audit.py`, `it.fails` in `frontend/src/test/audit.test.tsx`), a command output, or exact code lines.
Paths are relative to `backend/core/` or `frontend/src/` unless they start with another folder.

No finding is **critical** (no data corruption without a user action, no access-control break). Baseline before the audit:
842 backend tests passed.

## High

### AUDIT-1 · The in-app SHACL report calls every decimal number a Violation
- **Where:** `services/exporters/records.py:197` (`_literal`), used by `services/record_export.py` (`shacl`).
- **Scenario:** a number field without a datatype gets `xsd:decimal` (`schemas/profiles.py`, `DEFAULT_DATATYPE`); the KuR form has six
  such fields. Save `{"n": 3}`, open "Check completeness".
- **Expected:** no result. **Actual:** `violation · Value is not Literal with datatype xsd:decimal`. The downloaded Turtle of the
  same record conforms when validated outside the app. Cause: the literal is built from the Python number
  (`Literal(3, datatype=xsd:decimal)`); pyshacl 0.40 rejects that in-memory term, but accepts it after a Turtle round trip
  (checked for 0, 1, 3, 3.5). Integers (`xsd:integer`) are not affected.
- **Why nobody saw it:** the KuR test fills only numbers inside qualified sections, where a failing value is silently "not counted".
- **Also:** an integer field accepts `3.0` (JSON Schema `integer`) and exports the ill-typed `"3.0"^^xsd:integer`.
- **Fix:** build number literals from their lexical form (`Literal(str(value), datatype=…)`, integers as `str(int(value))`), and add
  one top-level field of every datatype to the "fully filled record conforms" test. Test: `test_decimal_number_conforms_in_the_report`.

### AUDIT-3 · Values at steps with a class never satisfy the shapes
- **Where:** `services/exporters/shacl.py:128` writes `sh:class <step class>` for every step with a class;
  `services/exporters/records.py:125,139,146` type only sections and references (`:170`, with `target_class`, not the step class).
- **Scenario:** a concept, URI or text-or-URI field whose last step has a class (the importer supports this:
  `importers/shacl.py`, "a class here only qualifies the step"). The KuR form has 7 qualified text-or-URI fields of this kind.
- **Expected:** a filled field conforms. **Actual:** unqualified: `Value does not have class …` for every value; qualified and
  mandatory: the filled field is reported as **missing** (`qualifiedMinCount`); qualified and optional (today's KuR fields): nothing
  is reported, and nothing is checked either (a non-conforming value is just not counted).
- **Fix:** type every value node with the step class in `_object`/`_value` (IRIs and the blank nodes of `_named`/free text), and use
  the step class before `target_class` for references. Test: `test_values_at_steps_with_a_class_conform` (4 cases).

### AUDIT-5 · A record write that overlaps a re-pin is checked against the old form
- **Where:** `services/records.py:91,147,156` (`profile()` reads `self.project.pinned_profile_release` as loaded at request start, no
  lock); `services/profiles.py:97-110` (`pin` revalidates and switches without locking the project).
- **Scenario:** an editor saves a record while the owner re-pins to a release with a different structure.
- **Expected:** the write is validated against the release that is pinned when it commits (or waits for the pin).
  **Actual:** it is validated against the old release and stored; `revalidate` did not see it. From then on **every** re-pin, even to
  the release that is already pinned, fails with "Some records do not fit the structure…", the record cannot be saved again without
  removing the unknown keys, and the export silently drops them.
- **Fix:** `select_for_update` the documentation project row in `RecordService.create/update` and in `ProfileService.pin`, and read the
  pinned release after the lock. Test: `test_record_write_racing_a_re_pin_is_checked_against_the_new_release` (deterministic: an
  in-flight service instance).

### AUDIT-8 · Links from other projects make a project undeletable (HTTP 500) and leak ids
- **Where:** `services/links.py:20-25` (`resolve_uri` links to a resource of **any** project with that URI, visible or not);
  `models/resources.py:53` (`on_delete=RESTRICT`); `services/projects.py:95`; `services/resources.py:146`.
- **Scenario:** Anna has an unreleased ontology that keeps original URIs (import mode "reuse"). Ben, in a private project of his own,
  creates a class with `subClassOf {"uri": "<one of Anna's class URIs>"}`.
- **Expected:** Anna can delete her class and her project; she learns nothing about Ben's private project.
  **Actual:** `DELETE /api/projects/{slug}` → `RestrictedError`, HTTP 500, for as long as Ben's link exists. Deleting the class → 409
  listing Ben's local id (`['RB4B3J']`), a resource of a project Anna cannot see. Any logged-in user can do this to any project whose
  element URIs they know (public projects, well-known ontologies).
- **Fix:** resolve cross-project targets only into projects the writer can see and only into *released* elements; on project delete,
  null the `target` of foreign links first (keep `target_uri`); filter `referrers` to the own project in the 409.
  WP-072 (draft) already plans the safe resolution; the delete path and the 409 are not in it yet and should be added there.
  Tests: `test_project_delete_survives_links_from_other_projects`, `test_resource_delete_does_not_name_resources_of_hidden_projects`.

### AUDIT-20 · The form designer silently overwrites a colleague's save
- **Where:** `components/profile-editor/profile-designer.tsx:40,56`: the edited copy (`draft`) is state created once, the revision
  is read from the query on every save.
- **Scenario:** A has the designer open (revision 7). B saves (revision 8). A's tab refetches the profile (window focus, remount after
  5 min stale time). A changes one setting and saves.
- **Expected:** 409 and the conflict dialog (the optimistic lock of WP-022). **Actual:** the request carries revision **8** with A's
  copy of revision 7; the server accepts it and B's changes are gone. No message on either side.
- **Fix:** keep the revision in the same state as the draft (set both on load, on save and on "Reload"); when the query brings a newer
  revision while the draft is clean, replace the draft, when it is dirty show the conflict dialog. Test: `AUDIT-20` in `audit.test.tsx`.

### AUDIT-21 · Restoring a browser draft silently reverts what others saved since
- **Where:** `lib/record-drafts.ts:27` (a draft stores only `{data, savedAt}`), `components/records/record-editor.tsx:150`
  (`setRaw(draft.take())` on top of the freshly loaded record and its `updated_at`).
- **Scenario:** A edits a record and leaves (draft in the browser). B adds a note and saves. A reopens the record and clicks "Restore".
- **Expected:** B's note survives (three-way merge with the version the draft was based on) or A is told about the conflict.
  **Actual:** the form shows A's old copy, the save carries B's `updated_at`, passes the optimistic lock and drops B's note.
- **Fix:** store the base (`data` and `updated_at` as loaded) with the draft and restore through `mergeRecords(base, draft, loaded)`,
  with the existing merge dialog for conflicts. Test: `AUDIT-21` in `audit.test.tsx`.

## Medium

### AUDIT-2 · `xsd:gYear` and `rdf:langString` fields can never conform
- **Where:** `services/importers/shacl.py:26` accepts both; `services/exporters/records.py:187-199` exports them as plain strings.
- **Actual:** every value is `violation · Value is not Literal with datatype …`, in the app and in external validators.
- **Fix:** type the literal for every datatype in `DATATYPE_KIND` (gYear when the value matches `^-?\d{4}$`, langString needs a language:
  either store one or map the field to `xsd:string` on import and report it). Test: `test_imported_datatypes_are_exported_with_their_type`.

### AUDIT-4 · An inverse step that ends in a literal writes invalid RDF
- **Where:** `services/exporters/records.py:104-107`; nothing in `schemas/profiles.py` or the importer forbids the combination.
- **Actual:** Turtle contains `"Jane" ex:made <record>` (a literal as subject; rdflib writes and reads it, other parsers reject the
  file); the JSON-LD export drops the triple (5 triples in, 4 out). Text-or-URI fields are fine (they write a node).
- **Fix:** reject inverse last steps for literal value kinds in `ProfileField.consistent` and report them as unsupported on import.
  Test: `test_inverse_step_with_a_literal_value_is_exportable`.

### AUDIT-6 · Re-pinning to a form with another root class leaves `Resource.type` behind
- **Where:** `services/records.py:179-193` (`revalidate` updates only `issues`); `type` is set once in `create` (`:150`).
- **Actual:** list filter `?type=<new class>` finds nothing, the export types the record with the new class, the API returns the old one.
- **Fix:** set `type` in `revalidate` (same `bulk_update`), or refuse a pin whose root class differs while records exist.
  Test: `test_re_pin_to_another_root_class_updates_the_record_type`.

### AUDIT-7 · The resources API writes non-records into documentation projects
- **Where:** `api/resources.py:103` and `services/resources.py:92` do not look at the project kind.
- **Actual:** `POST /api/projects/doc/resources {"type": "skos:Concept", …}` → 201. The row appears in the record list (no label), is
  exported as a record of the root class, and blocks every later pin: `2BCGP3 (-): Additional properties are not allowed ('prefLabel'…)`.
  Only an editor can do it, and only through the API. The same API also deletes records (`DELETE …/resources/item?local_id=<uuid>` → 204).
- **Fix:** `ResourceService` refuses documentation projects (404, as `RecordService` does for the other kinds); more generally check
  that the type belongs to the project kind. Test: `test_resources_api_refuses_documentation_projects`.

### AUDIT-11 · A literal `sh:targetClass` becomes the root class
- **Where:** `services/importers/shacl.py:48`; `ProfileService.create` stores `root_class` unvalidated (`services/profiles.py:46-54`).
- **Actual:** the dry run reports `root_class: "not an iri <>"`; records get that as `type` and the export writes it as an IRI.
- **Fix:** require a `URIRef` in the mapper and validate `root_class` as `HttpUri` in `ProfileService.create`. Test: `test_root_class_must_be_an_iri`.

### AUDIT-16 · The two reports rank the same problem differently
- **Where:** `services/exporters/shacl.py:20,158`: only mandatory/recommended fields get `sh:severity`; value constraints of
  optional and conditional fields default to `sh:Violation`.
- **Actual:** free text in an optional concept field: stored issue `warning` (ADR-0021 "only warn"), completeness check `violation`.
  Same for a malformed date or URI (`value.format` warning vs. violation).
- **Fix:** write `sh:severity sh:Warning` on property shapes of optional/conditional fields (their only possible results are value
  problems), or split count and value constraints. Decide and note it in ADR-0010. Test: `test_free_text_in_an_optional_concept_field_only_warns`.

### AUDIT-22 · Three-way merge treats sections with a field called `identifier`, `text`, `uri` or `ref` as one value
- **Where:** `lib/record-merge.ts:15-20`. The comment says record keys never use these words; `ProfileTree` derives keys from property
  local names, so `dcterms:identifier` gives exactly `identifier`. Known since the WP-024 review (item 4, "coarser conflicts, no data
  loss"); the test shows that the loss happens when a side is picked.
- **Actual:** two people changing different fields of such a section get a conflict on the whole section; picking a side drops the
  other person's field.
- **Fix:** decide "value object" from the schema (`$ref` to `#/$defs/concept|reference`), which `MergeDialog` already has, instead of
  from key names. Test: `AUDIT-22` in `audit.test.tsx`.

### AUDIT-23 · An open record form never learns about a re-pin by someone else
- **Where:** `hooks/use-records.ts:39` (`staleTime: Infinity`; the key holds slug and kind, not the pinned version).
- **Actual:** after another member re-pins, an open tab keeps the old form until a full reload; saving answers 422 with structure
  messages the form cannot map to a field. (The ETag makes revalidation cheap, but no request is sent.)
- **Fix:** put `project.pinned_profile.version` into the query key (the project query is refetched on focus), or drop `Infinity`.
  No test (needs two sessions); evidence: the code line.

### Q-A · A frozen or continued import can never be deleted
- **Where:** `services/projects.py:91-95`: imports create a base release, so the project is `released` from its first second.
- **Actual:** `DELETE` → 409 "A released project cannot be deleted; deprecate its resources instead", also for the site admin; a
  frozen project cannot deprecate anything either. A wrong file or a typo in the short name stays forever and keeps the slug.
- This is a design question, not a code defect → proposed row for `docs/open-questions.md` (README): allow deletion while nothing
  references the project's releases (no pin, no profile on its ontology release, no derived profile)?

## Low

| ID | Finding | Where | Evidence / fix |
|---|---|---|---|
| AUDIT-9 | Deeply nested JSON-LD → `RecursionError`, HTTP 500 instead of 422 | `services/importers/rdf.py:71-72` | catch `RecursionError` with `ValueError`. Test `test_deeply_nested_json_ld_is_a_readable_error` |
| AUDIT-10 | `sh:in` list with an `rdf:rest` cycle → `ValueError`, HTTP 500 | `services/importers/shacl.py:204` | catch and add to `errors`. Test `test_recursive_sh_in_list_is_a_readable_error` |
| AUDIT-12 | `""` in a mandatory field: validator "missing", SHACL sees a value | `services/record_validation.py:51` vs `services/exporters/records.py:95` | skip `""`/`[]` in the writer as the validator does. Test `test_empty_string_…` |
| AUDIT-13 | Mandatory field with inner steps and no own value (`{"title": {}}`) is reported by neither side | `services/record_validation.py:62` | report `field.missing` when `@value` is absent and the field is required. Test `test_mandatory_field_with_inner_steps_…` |
| AUDIT-14 | `shapes.ttl` keeps its ETag after title/license changes (304 with a stale header) | `api/profiles.py:30` | bump `Project.revision` in `ProjectService.update` or add `updated_at` to the ETag. Test `test_shapes_etag_…` |
| AUDIT-24 | While the "draft found" banner is open, typing is not drafted; a later "Restore" replaces what was typed since | `hooks/use-record-draft.ts:16` | decide the offer before the form is editable, or dismiss it on first input |
| AUDIT-25 | Number options compare numerically in the validator ("1.0" allows 1) but as RDF terms in `sh:in` | `services/record_validation.py` (`_allowed`), `services/exporters/shacl.py` (`_options`) | normalise option literals on save; visible once AUDIT-1 is fixed |
| AUDIT-26 | Owners can change title and license of a **frozen** project (`PATCH` → 200); the live shapes header then differs from the base release | `services/projects.py:69` | decide: visibility only for frozen projects? (STATUS says "frozen projects refuse writes") |

## Checked and found in order
- **Releases:** immutable (`Release.save`), one at a time per project (row lock), version conflicts → 409, snapshot byte-stable;
  released resources and records cannot be deleted; deprecation mirrors `replaced_by` into links.
- **Derive / pin permissions:** private profiles of others → 404; pin revalidates atomically (apart from AUDIT-5).
- **Importers:** duplicate labels (also `@en`/`@EN`), self and mutual `broader`/`narrower` cycles, 2 MB literals, blank-node schemes
  and concepts, odd language tags, `javascript:` IRIs, blank-node shape cycles, exponential section expansion (budget of 10 000
  visits), duplicate paths and names: all rejected with a readable 422. JSON-LD remote contexts in term definitions and inside
  `@graph` are caught (kept as a regression test). 100 000 concepts import in 20 s; a 20 000-deep hierarchy imports in 5 s.
- **Optimistic locks:** record lock (millisecond `updated_at`), profile `revision`, membership changes under the project lock.
- **Unsaved-changes guard:** blocks in-app navigation and tab close; a new record's first save and a delete pass through `allow()`.
- **Query invalidation:** record writes refresh lists, record, schema, identifiers and project; profile saves update the cache;
  the completeness check always refetches (`staleTime: 0`).

## Known gaps (already on the roadmap, listed for completeness)
- References `{ref}` between records are not checked and not protected on delete (no `ResourceLink` rows for records, WP-042).
- Stored `issues` are computed at write and at re-pin only; a vocabulary change does not refresh `binding.outside`.
- `Project.binding_overrides` is defined but not read anywhere (`RecordValidator.check(bindings=…)` is never passed a value).
