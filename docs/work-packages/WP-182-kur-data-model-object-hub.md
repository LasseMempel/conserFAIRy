# WP-182: KuR data model with the object as hub (seed change)

Status: ready   <!-- ready set by the human 2026-11-24 ("If everything is decided set them ready") -->

Tier: strong   ·   Depends on: WP-186, WP-188, WP-189 (batch Addresses and organisations changed the same seeds)   ·   Size: M, upper end after D1/D4/D9 (one commit series; data rewrite of the example counted apart, see Seams)

## Goal
The regenerated KuR data model is connected in the ontology view: every relation the KuR form uses is an own KuR property with KuR
"applies to" and "value", a subproperty of the CRM property used for it today (Q135 a). The KuR form turns around the object: the
object is the default page (until WP-172) and lists its condition assessments, interventions, examinations, monitorings, samplings,
risk assessments, conservation concepts and documentations; risk assessment and conservation concept become pages (an intervention
links to its concept); conservation conditions, handling recommendations and previous environmental conditions become sections of
the object; the documentation keeps the record metadata and links only to the object. The example project follows (Q109).

## Read first
`fixtures/build/README.md`; `fixtures/build/build.py` (docstring; blocks "kur-Properties, die Knoten verbinden" ~line 290,
"Seiten" ~line 428, back reference ~line 646); `fixtures/build/kur-mapping.csv` (header and the `Knoten` rows; the `+objektbezug-*`
rows); `fixtures/examples/README.md`; `docs/adr/0028-records-are-things-forms-are-views.md` § 4, § 10; `docs/adr/0029-cidoc-crm-reference-model.md`
§ 5; `backend/core/tests_demo.py`; `docs/demo.md` § Part 1, § Part 2.

## Seams
- Seeds read by tests (field keys change from `P70_documents@X` to the local names of the new KuR properties): find them with
  `grep -l "kur-shapes\|kur-ontologie\|kur-example" backend/core/tests*.py`; today `tests_demo.py`, `tests_ontology_checks.py`
  (`len(checks.items()) == 20` on the KuR ontology), `tests_editions.py`, `tests_uri_overlaps.py`, `tests_property_candidates.py`.
  Each is rerun; an assertion on a count or key that only described the old seed is rewritten and named in the summary.
- `core/tests_record_fixture.py` → `frontend/src/test/fixtures/record-schemas.json` (generator output): regenerate if it is built
  from the KuR form; frontend tests that name KuR keys (`grep -rl "P70_documents" frontend/src`).
- `seed_example` validates every example record like the app does and stops on structure errors: `make db-reset && make demo` is the
  end-to-end check (`tests_demo.py` runs the same seeds).
- `docs/demo.md` steps 1–3 and 10–11 name the old entry point (documentation record) and the lists below it.
- The example JSON (`fixtures/examples/kur-example.json`, ~790 lines) is data: its rewrite is not counted in the M budget, but
  it is reviewed by `seed_example` and `tests_demo.py`.
- WP-172 later removes `default_class`; until then the generator's "exactly one default page" rule moves from Dokumentation to Objekt.

## Tasks
1. `fixtures/build/kur-relations.csv` (new, D2): one row per own relation property: `kur_property`, `label_de`, `label_en`,
   `cidoc_property_super`, `definition_de` (optional). Domain and range are not written in it: the generator collects them from the
   paths that use the property (union lists, ADR-0029 § 5), so they cannot drift from the form.
2. `kur-mapping.csv`:
   - every hop between two KuR classes in `pfad_zum_knoten` and every `Verweis` field to a KuR page uses a `kur:` property from
     task 1 instead of the CRM property (D1, D3);
   - Objekt: no parent and no mode (default page); Dokumentation, Zustandserfassung, Erhaltungsmassnahme, Untersuchung, Monitoring,
     Probennahme, Gefaehrdungsbewertung, Erhaltungskonzept: `mode=list`, parent Objekt, hop = the inverse step of today's
     `+objektbezug-*` field (D4), whose row is deleted (the generated back reference replaces it);
   - KonservatorischeBedingungen, Umgangsempfehlungen, Lagerungsphase: `mode=part`, parent Objekt (D5);
   - Erhaltungsmassnahme → Erhaltungskonzept stays a *pick existing* reference (`+planbezug-Erhaltungsmassnahme`, P33 → own property);
   - Dokumentation keeps rights, language, record creation and change; its only link to a thing is the object (`P70` → own property);
   - Herstellung and Eingang: new `Knoten` rows, `mode=part` under Objekt; dating, creator, technique, provenance and date of
     receipt move into them (D1 c, D4); Probe: `mode=list` under Probennahme; Untersuchung: also a list under Probe (D9);
   - single-step CRM fields use their D1 (a) property.
3. `build.py`: reads `kur-relations.csv`; writes each own property as `owl:ObjectProperty` with label de/en, `rdfs:subPropertyOf`
   the CRM (or CRMsci) property, `rdfs:domain`/`rdfs:range` from the collected uses (one class or `owl:unionOf`); stops when a path
   uses a `kur:` property missing from the CSV or a CSV row is unused; the old "hat <label>" branch is replaced by it
   (`kur:hatArbeitsaufwand` gets a row). Ontology `owl:versionInfo` and profile version bumped (D6). The CSV also holds the
   value properties of D1 (a) and the hops of the event sections of D4; a class may be a linked list under several parents, one
   node row per parent with its own back-reference property (D9). `beispiel-datensatz.ttl` is deleted (D8).
4. Regenerate `fixtures/seeds/kur-ontologie.ttl` and `kur-shapes.ttl`; two runs byte-identical; `git diff` shows only the intended changes.
5. `fixtures/examples/kur-example.json`: object records first (brooch, necklace) carrying the moved sections; documentation records
   link to their object; risk assessment and conservation concept become own records; the intervention links to the concept; every
   linked-list child links its object. `make db-reset && make demo` runs clean.
6. Tests of § Seams follow; `docs/demo.md` (Part 1 opens the object; Part 2 starts with "New record" on the object page and adds the
   documentation and a condition assessment from its lists); `fixtures/build/README.md`, `fixtures/examples/README.md`;
   `docs/STATUS.md` (Seeds line), `CHANGELOG.md`.

## Acceptance criteria
- In the KuR data model's graph (switch "classes of built-on data models" off) every KuR class used by the form is connected to
  Objekt through drawn relations; no KuR page class stands alone.
- Every own relation property has a KuR domain and range and exactly one CRM (or CRMsci) superproperty; the ontology checks report
  no `ontology.no_crm_superproperty` for them.
- `make demo`: the KuR form's default page is Objekt; Objekt lists documentations, condition assessments, interventions,
  examinations, monitorings, samplings, risk assessments and conservation concepts; the example has records on each page.
- Every form field outside the ADR-0029 § 8 patterns uses an own KuR property with one CRM (or CRMsci) superproperty (D1).
- The example object has a production, a receipt, and a sampling whose sample lists an examination (D4, D9).
- Two runs of `build.py` give byte-identical files.

## Tests required
Updated `tests_demo.py` (default page Objekt; one example record per page; the intervention links its concept; documentation links
only the object); the seam tests of § Seams pass with the new seeds; regenerated frontend fixture if it comes from the KuR form.
No generator tests (fixture tooling, README).

## Out of scope
The thesaurus and the CIDOC CRM files (never edited). Dropping the default page (WP-172). Inverse property names (D7). Restrictions
for CRM properties between own classes (WP-183). Linked list "+ link existing" (WP-181).

## Decisions
Planned seed change (Q109, announced here): `fixtures/build/kur-mapping.csv`, new `fixtures/build/kur-relations.csv`,
`fixtures/build/build.py`, regenerated `fixtures/seeds/kur-ontologie.ttl` and `fixtures/seeds/kur-shapes.ttl`,
`fixtures/examples/kur-example.json`, `docs/demo.md`. `scheme.ttl`, `conceptsData.csv`, `kur-bindings.csv` and
`beispiel-datensatz.ttl` stay (D8).
- D1 **Which relations get an own property?** **Recommendation: every hop between two KuR classes** (pages and sections:
  Objekt → numbers, Zustandserfassung → Zustand → Schaden, Messung → dimensions, Eingriff → Materialeinsatz …) and every reference
  to a page (persons, organisations, devices, samples, concept). Literal steps inside a section (`P1>E42>P190`) stay CRM paths:
  they are values, not relations, and do not connect the graph.
- D2 **Where do labels and superproperties live?** **Recommendation: a new `kur-relations.csv`** (one row per property) instead of
  more columns in `kur-mapping.csv`, whose rows are scheme notations, not properties; domain and range collected from the uses.
- D3 **One property per CRM property and meaning, or one per pair of classes?** E.g. `P14_carried_out_by` → Person is used by eight
  activities. **Recommendation: one per meaning with union lists** (`kur:zustaendigePerson` ⊑ `P14`, applies to the eight
  activities; `kur:durchfuehrendeEinrichtung` ⊑ `P14`), about 25 properties in all, so the graph shows one relation name per
  meaning (ADR-0029 § 5). Field keys stay unique per page (same rule as today).
- D4 **Direction and superproperty of the object relations.** Today the documentation `P70_documents` every part, and the
  `+objektbezug-*` fields name the CRM-correct property from the event to the object (`P34_concerned`, `P31_has_modified`,
  `P12_occurred_in_the_presence_of`, `sci:O3_sampled_from`, `P140_assigned_attribute_to`, `P129_is_about`; documentation:
  `P70_documents`). **Recommendation: own properties in that CRM direction (event → object), each a subproperty of that CRM
  property**; the object's list walks the inverse step, as linked lists do (ADR-0028 § 5). "The CRM property used today" is read as
  the object-relation field of the row, since P70 from the documentation no longer applies once the object is the hub.
- D5 **Sections of the object: which CRM superproperty?** Conservation conditions and handling recommendations (`E73`) use
  `P129_is_about` → Objekt today, previous environmental conditions (`E5`) hang on the documentation by `P70`. **Recommendation:**
  conditions and recommendations keep `P129_is_about` (own property, section → object; the object's section is the inverse step);
  previous environmental conditions: own property ⊑ `P12_occurred_in_the_presence_of` (event → object), same pattern.
- D6 **Versions.** **Recommendation: ontology `0.2-entwurf`, form `0.4`** (the example pins `0.4`); dev databases are reset anyway
  (no backward compatibility in dev), the bump only makes the change visible in the version list.
- D7 **Inverse names (`owl:inverseOf`)** for the object lists ("has condition assessments"). **Recommendation: not now**; list
  headings come from the child page's class; inverses can be added in the CSV later without a form change.
- D8 **`beispiel-datensatz.ttl`** (invented test record in `fixtures/build/`, read by no test). **Recommendation: leave it**; it
  documents the old mapping and is not loaded; delete it in this package if the human prefers no stale example.
- D9 **Examinations of a sample.** Untersuchung today points to "object or sample" (`P12` → Objekt ∪ Probe). **Recommendation: listed
  under the object only; the field keeps the union, so an examination of a sample is still recorded** (no second back reference).
- D10 **Object references of sections inside a page** (added at Prepare 2026-11-24): `+objektbezug-Messung` (`P39_measured`) and
  `+objektbezug-Zustand` (`^P44_has_condition`) point from sections of the condition assessment straight to the object.
  **Recommendation: delete both rows**; the section reaches its object through its condition assessment (one way to the object, as
  for the documentation), and the graph stays connected through the own hop properties of D1.

**Answers (human 2026-11-24):** D2, D5, D6, D7, D10 as recommended. D3 yes: reuse a fitting property, a new one only for a
different relation. D8: delete `beispiel-datensatz.ttl`, no hand-made replacement (the example project's RDF download is the
current one).
- D1 decided: a complete KuR application ontology mapped to CIDOC CRM. (a) Fields that use one CRM property directly (`P2`, `P45`,
  `P32`, `P72`, `P104`, `P33`, `P141`, `P16`, `P67`, `P55`, `P125`, `P105`; ~19 fields) get an own KuR property each, a
  subproperty of that CRM property; fields of the same meaning share one (D3). (b) The CRM patterns of ADR-0029 § 8 (names,
  identifiers, measurements, time spans: `P1 → E41/E42 → P190`, `P102 → E35`, `P40/P43 → E54 → P90/P91`, `P4 → E52 → P82`) stay
  as they are. (c) The hidden events of the object (`^P108 → E12`: dating, creator, technique, provenance; `^P24 → E8`: date of
  receipt) become the event classes of D4. `^P92` (date of manufacture of a used material) stays a path: it is not the object's
  history.
- D4 decided: the ontology is event-based (event → object, as CRM: production `E12`/`P108` is the object's start, then receipt
  `E8`/`P24`, storage phases `E5`, assessments `E14`/`P34`, interventions `E11`/`P31`, samplings `O3` …), the form is object-centred
  (linked lists walk the step backwards, ADR-0028 § 3). New classes `kur:Herstellung` ⊑ `E12` and `kur:Eingang` ⊑ `E8`,
  sections (`mode=part`) of Objekt with own hop properties; the six object fields of (c) move into them.
- D9 decided (b), CRM-exact: Objekt → Probennahme (list, `O3`) → Probe (list instead of pick, own property ⊑ `sci:O5`, the
  sample stores the inverse step) → Untersuchung of the sample (list under Probe). Untersuchung is listed under two parents, each by
  its own property: `kur:untersuchtesObjekt` and `kur:untersuchteProbe` (both ⊑ `P12`, today's step; both optional, a record names
  one). No app code change: every record page already shows its own linked lists, so the nesting is page by page (object → sampling
  → sample → its examinations). The generator learns that one class may be a list under several parents (task 3). Showing the
  whole chain on the object page at once is WP-203 (code, later).
