# WP-214: Spike — JSON-LD as the stored and exchange format

Status: done   <!-- ready set by the human 2026-11-25 ("ready") -->

Tier: strong   ·   Depends on: -   ·   Size: M (time-boxed: 4 agent sessions; D1 (a), human 2026-11-25)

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
`docs/work-packages/WP-217-data-format-decision.md` § Scorecard (the report fills it);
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
   Try deriving the record context and the JSON Schema from the stored shapes. Then try the alignment rules as data: load the stored
   shapes and the ontology (both JSON-LD, read into one in-memory rdflib graph, no triple store) and check a few of the rules now in
   `ProfileField.consistent` and the designer (domain of a field's property fits the class form's class, range fits the nested class,
   value kind fits datatype/object property) as SHACL(-SPARQL) shapes over that graph with pyshacl; compare with the Python rules on
   error codes (ADR-0027), messages and time.
3. **Vocabularies and ontologies (prototype, D1 (a)):** a context generated from the property registry (ADR-0016); convert the
   thesaurus seed and the KuR ontology with it, compact incoming RDF with the same context, and list what the importers and
   `ResourceRdfWriter` would still have to do (derived properties of ADR-0011, deprecation, release headers, foreign elements); expand the
   converted entries and compare with today's SKOS/OWL export like task 1.
4. **Measure:** expansion and pyshacl time per record at KuR size and for an export of 1000 records; frontend impact (how API types
   look with `@id`/`@type`/`@value` aliases in the generated client); estimated lines removed and added per kind.
5. **Report** in `docs/archive/spikes/wp-214.md`: the WP-217 scorecard filled in, per kind *adopt / not / later* with reasons, the
   risks below answered. No ADR here: WP-217 compares this spike with LinkML (WP-215) and the form-only approaches (WP-216).
   Also: whether trying `pyld` is worth it (D3), and what a fuller JSON-LD use would add beyond the fixed form (D4), each as a
   proposed follow-up, not done here.

## Acceptance criteria
- The report answers, per kind, with numbers: does the expanded stored data equal today's RDF (or why not), does it conform in
  pyshacl, how fast, what code goes, what record/API format changes.
- Every risk below has an answer: silently dropped keys (a misspelled key vanishes from the export), many equivalent JSON-LD forms
  (how one fixed form is enforced), versioning of record contexts with profile releases, the same property under several keys,
  `@reverse` together with linked lists, three-way merge and `ResourceLink`/`GraphService` unaffected.

## Tests required
pytest for the spike scripts only (round trip of one record, one concept, one class, one shape), network blocked.

## Out of scope
Changing any app code, API or stored data. Storing triples (decided against: ADR-0001). JSON-LD processing in the frontend. Fuller
JSON-LD use (framing, several contexts per kind, JSON-LD processing beyond the fixed form): explored after the spike (D4).

## Decisions (human 2026-11-25)
- D1 **How deep per kind: (a)** prototype all four kinds (records, shapes, vocabularies, ontologies); time box 4 sessions.
- D2 **What stays after the spike: (b)** the report plus the conversion scripts in `backend/spikes/jsonld/` until Q168 is decided,
  removed by the first follow-up package or when Q168 is decided "no".
- D3 **Library: (a)** rdflib's built-in JSON-LD support first. After the spike the report says whether trying `pyld` (full JSON-LD 1.1
  incl. framing) is worth it.
- D4 **Record format: yes**, the strict variant: value with parts becomes a node with a value property (Q167); app-only data under
  one reserved key outside the context. Fuller JSON-LD use is explored after the spike.
- D5 **Queue position: as soon as possible**, before work that depends on JSON vs JSON-LD: in line 1 right after 076; 215–217 and
  then 213 form line 2 (human 2026-11-25).
- Part of one comparison (human 2026-11-25): JSON-LD (214) and LinkML (215) as one format for every resource kind, against
  form-only approaches, SHACL form renderers and ShEx (216); WP-217 decides Q168 from the three reports.

## Human steps
Decide Q168 after reading the report.

## Result
Report: `docs/archive/spikes/wp-214.md` (1 of 4 sessions). Records **not** (RDF agrees 26/26, but stored types, dirty values that
vanish or change silently, and both checks stay), profiles/shapes **later** (lossless fixed form, Q167 fixable in the data; mapper
and designer stay, SHACL-SPARQL alignment 30x slower), vocabularies and ontologies **not** (entries agree, small gain). Spike code
in `backend/spikes/jsonld/` until Q168 is decided (D2).

## Review
