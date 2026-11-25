# WP-214: Spike — JSON-LD as the stored and exchange format

Status: draft

Tier: strong   ·   Depends on: -   ·   Size: M (time-boxed: 3 agent sessions)

## Goal
A written decision (Q168) backed by measurements: is fixed-form JSON-LD (plain JSON plus one context per resource kind, never
expanded in the frontend) a better stored and API format than today's own JSON, per resource kind (records, profiles, vocabularies,
ontologies)? Production data stays JSON in PostgreSQL (ADR-0001); the question is only whether that JSON should be JSON-LD, so that
RDF export, RDF import and SHACL checks use one standard mapping instead of our own writers, mappers and a second validator.

Background (WP-076, human 2026-11-25): every mismatch fixed in WP-076 and the open Q167 is a translation gap between three things
generated from the profile (JSON Schema, SHACL shapes, the record → RDF writer), checked twice (`RecordValidator` on JSON, pyshacl on
the derived RDF). A large share of current work keeps the form designer, the ontology and these rules aligned. Hypothesis to test:
the gain may lie mostly in the **shapes** (a profile stored as its SHACL shapes in JSON-LD, so the designer edits the shapes and
import/export are compaction/expansion), or mostly in the **records**, or in both; vocabularies and ontologies only if they simplify
the architecture too.

## Read first
`docs/adr/README.md` (rows 0001, 0003, 0010, 0011, 0012, 0016, 0017, 0018, 0019, 0021, 0028); `docs/open-questions.md` Q167, Q168;
`backend/core/services/exporters/records.py` (module docstring, `_object`, `_value`); `backend/core/services/exporters/shacl.py`
(module docstring); `backend/core/services/importers/shacl.py` (module docstring); `backend/core/services/record_values.py`;
`backend/core/services/profile_schema.py` (module docstring); `docs/domain-model.md` § Resource data format.

## Seams
- Nothing in the app changes: spike code lives in `backend/spikes/jsonld/` (scripts and their tests), outside `core/`, and is
  deleted before the package ends except what the report needs to be reproducible (D2).
- Inputs are the committed seeds and the example project (`fixtures/seeds/`, `fixtures/examples/`); never edited.
- ADR-0018: contexts are built in or generated, never fetched; parsing runs with the network blocked (`no_network`).

## Tasks
1. **Records:** generate a context from the KuR profile release (terms = today's record keys, `@type` per value type, `@reverse` for
   inverse steps, one term per qualified step with its class); convert the example records to it (D4 lists the format changes:
   value with parts, free text in term fields, own-ID references, `sameAs`/`seeAlso`, app-only data such as stored labels and
   `unverified`); expand them and compare with `RecordRdfWriter` output (isomorphic, or every difference named); run pyshacl on the
   expanded data against today's shapes. Show how Q167 and the WP-076 cases (gYear, step classes, empty values) behave.
2. **Shapes / profiles:** store the KuR shapes as compact JSON-LD with a fixed context; round trip against `kur-shapes.ttl`; sketch
   what the form designer would edit, and which parts of `ShaclProfileWriter`, `ShaclProfileMapper` and `ProfileField.consistent`
   would remain (rules about the ontology, e.g. domain/range and nesting modes, stay app logic either way: name them).
   Try deriving the record context and the JSON Schema from the stored shapes.
3. **Vocabularies and ontologies (paper plus script, D1):** a context generated from the property registry (ADR-0016); convert the
   thesaurus seed and the KuR ontology with it, compact incoming RDF with the same context, and list what the importers and
   `ResourceRdfWriter` would still have to do (derived properties of ADR-0011, deprecation, release headers, foreign elements).
4. **Measure:** expansion and pyshacl time per record at KuR size and for an export of 1000 records; frontend impact (how API types
   look with `@id`/`@type`/`@value` aliases in the generated client); estimated lines removed and added per kind.
5. **Report** in `docs/archive/spikes/wp-214.md`: per kind *adopt / not / later* with reasons, the risks below answered, and, if
   anything is *adopt*, a draft ADR (Status: proposed) and the split into packages (records first, D5).

## Acceptance criteria
- The report answers, per kind, with numbers: does the expanded stored data equal today's RDF (or why not), does it conform in
  pyshacl, how fast, what code goes, what record/API format changes.
- Every risk below has an answer: silently dropped keys (a misspelled key vanishes from the export), many equivalent JSON-LD forms
  (how one fixed form is enforced), versioning of record contexts with profile releases, the same property under several keys,
  `@reverse` together with linked lists, three-way merge and `ResourceLink`/`GraphService` unaffected.

## Tests required
pytest for the spike scripts only (round trip of one record, one concept, one class, one shape), network blocked.

## Out of scope
Changing any app code, API or stored data. Storing triples (decided against: ADR-0001). JSON-LD processing in the frontend.

## Decisions
- D1 **How deep per kind.** (a) prototype all four kinds; (b) prototype records and shapes, vocabularies and ontologies by script
  and paper only. **Recommendation: (b)**: the mismatches and the designer work sit in records and shapes; the other two get enough
  evidence from converting the seeds.
- D2 **What stays after the spike.** (a) nothing but the report; (b) the report plus the conversion scripts in `backend/spikes/jsonld/`
  until the decision is made. **Recommendation: (b)**, removed by the first follow-up package or when Q168 is decided "no".
- D3 **Library.** (a) rdflib's built-in JSON-LD parser (already a dependency); (b) add `pyld` (full JSON-LD 1.1 incl. framing).
  **Recommendation: (a) first**; `pyld` only if rdflib lacks a feature the spike needs (type-scoped contexts, framing), named in the
  report as a new dependency.
- D4 **Record format changes to try.** Value with parts becomes a node with a value property (JSON-LD forbids parts next to
  `@value`, Q167); app-only data under one reserved key outside the context. **Recommendation: yes**, both, so the spike measures
  the strict variant.
- D5 **Queue position.** **Recommendation:** a new line 2 of the order, after "RDF everywhere" and before "Own and foreign by
  namespace": 206/211 and the form designer line (7) would be shaped differently if records and shapes move to JSON-LD. WP-213
  (severity levels) continues in batch 1; its two levels are needed either way.

## Human steps
Decide Q168 after reading the report.

## Result

## Review
