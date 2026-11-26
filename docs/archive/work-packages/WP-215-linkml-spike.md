# WP-215: Spike — LinkML as the one model behind every resource kind

Status: done   <!-- ready set by the human 2026-11-25 ("ready") -->

Tier: strong   ·   Depends on: WP-214 (its comparison scripts and context)   ·   Size: M (time-boxed: 3 agent sessions)

## Goal
Measured answer for WP-217: would one LinkML schema per resource kind (records per profile release, profiles, vocabularies,
ontologies) be a better single source than today's own JSON plus three generated artefacts? LinkML generates JSON Schema, SHACL,
a JSON-LD context, OWL and Python (pydantic) classes from one model, so a profile could be stored as (or compiled to) a LinkML
schema and every other format derived by its generators. Production data stays JSON in PostgreSQL (ADR-0001).

## Read first
`docs/work-packages/WP-217-data-format-decision.md` § Scorecard; `docs/work-packages/WP-214-json-ld-spike.md` § Tasks and its report
`docs/archive/spikes/wp-214.md`; `docs/adr/README.md` (rows 0001, 0010, 0016, 0017, 0018, 0027, 0028); `docs/open-questions.md`
Q167, Q168; `backend/core/services/profile_schema.py` (module docstring); `backend/core/services/exporters/shacl.py` (module
docstring); `backend/core/services/profile_tree.py` (module docstring).

## Seams
- Nothing in the app changes: spike code in `backend/spikes/linkml/`, outside `core/`; `linkml` (and `linkml-runtime`) added only
  to a spike dependency group in `backend/pyproject.toml`, removed with the scripts (D2 as in WP-214).
- Inputs are the committed seeds and the example project; never edited. ADR-0018: generators run with the network blocked; no
  imported schema is fetched (`imports` only from local files).

## Tasks
1. **Profiles → LinkML:** convert the KuR profile release to a LinkML schema (class form → class, field → slot with `slot_uri`,
   nesting `inline` / `list` / `reference` → `inlined` / `inlined_as_list` / not inlined, value kinds → ranges and types, options →
   enums, labels in de and en). Show how multi-step CRM paths, inverse steps and qualified steps (step classes) are expressed
   (in-between classes? `inverse`?), and what cannot be.
2. **Generate and compare:** from that schema generate JSON Schema, SHACL and a JSON-LD context; compare them with
   `ProfileSchemaBuilder` output (form rendering, conformance), `kur-shapes.ttl` (pyshacl on the example records) and WP-214's context
   (expanded example records vs `RecordRdfWriter`, reuse WP-214's scripts). Run the WP-076 cases (gYear, empty values, number options,
   inverse literal, Q167) through LinkML's own validator and through pyshacl with the generated shapes.
3. **Vocabularies and ontologies:** a LinkML schema for today's entry JSON of SKOS concepts and OWL classes/properties (ADR-0016
   registry); generate the context and compare the converted thesaurus seed and KuR ontology with today's export, as in WP-214
   task 3. Name what LinkML adds over a hand-written context for these two kinds (if anything).
4. **Form designer:** what the person would edit (the LinkML schema directly, or our profile compiled to it); which of today's
   alignment rules (`ProfileField.consistent`, domain/range, nesting modes) LinkML checks itself, and which stay app logic.
5. **Dependency and speed:** install size and dependency tree of `linkml` vs `linkml-runtime`, licences, release cadence; time to
   generate all artefacts for one profile release (on save? on release?); whether runtime needs only `linkml-runtime`.
6. **Report** in `docs/archive/spikes/wp-215.md`: the WP-217 scorecard filled in, per kind *adopt / not / later* with reasons.

## Acceptance criteria
- The report answers, per kind, with numbers: what the generated artefacts lose or add against today's, which profile constructs
  have no LinkML form, how big the dependency is, how fast generation runs.

## Tests required
pytest for the spike scripts only (one profile → schema → shapes and context round trip), network blocked.

## Out of scope
Changing app code, API or stored data. LinkML in the frontend. Schema sheets and other LinkML tooling beyond the generators named.

## Decisions
- D1 **Profile source in the spike (human 2026-11-25: (a) first, then (b) for one class form).** (a) convert our profile JSON to LinkML (the designer keeps its model, LinkML is a compile
  target); (b) write the KuR schema as LinkML directly (LinkML becomes the model the designer edits). **Recommendation: (a) first,
  then (b) for one class form**: (a) shows what LinkML derives better, (b) what editing it would mean.

## Human steps
None until WP-217.

## Result
Report: `docs/archive/spikes/wp-215.md` (1 of 3 sessions). LinkML **not** for any kind:
- **Records:** the generated JSON Schema accepts 13/26 example records (`P4_has_time-span` is renamed `_span`, no switch keeps
  it); the context reproduces 0/26; the generated SHACL reports 128 results against today's 15.
- **Profiles:** no form for inverse steps, qualified steps, linked lists, bindings, number options, `conditional`, warnings, a
  second language.
- **Vocabularies and ontologies:** no language maps.
- **Dependency:** `linkml` adds 70 packages and 129 MB (pytest and sphinx at runtime); generation takes 0.4–0.6 s per release.
- **Kept idea:** the in-between class with `rdf:value` confirms the Q167 fix.

Spike code in `backend/spikes/linkml/`, `linkml` in the `spike` dependency group (pydantic 2.13.4 → 2.13.5 in the shared
lock), until Q168 is decided.

## Review
