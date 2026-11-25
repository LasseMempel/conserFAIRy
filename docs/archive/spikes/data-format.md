# WP-217 — Data format decision (Q168): the three spikes compared

Sources: `wp-214.md` (fixed-form JSON-LD), `wp-215.md` (LinkML), `wp-216.md` (SHACL form renderer, ShEx). Inputs were the same in
all three: KuR form 0.4 (14 class forms, 155 fields), the 26 example records, the thesaurus and the KuR data model, never edited.
Production data stays JSON in PostgreSQL whatever is chosen (ADR-0001).

## Recommendation

**Keep today's own JSON for every kind, and keep today's form renderer.** No format is adopted, so no ADR is needed for an adoption.
Fix what the spikes found wrong in our own SHACL writer (Q167, number options, Q169) instead. Q170 is new and asks to check the
number options.

| Kind | JSON-LD (214) | LinkML (215) | Form-only (216) | Recommendation |
|---|---|---|---|---|
| Records | not | not | not (shacl-form, ShEx) | keep own JSON and own renderer |
| Profiles (forms) | later, the only candidate | not | – | keep the class forms as the edited and stored model; revisit only if an outside tool must *edit* our shapes |
| Vocabularies | not | not | out of scope | keep |
| Ontologies | not | not | out of scope | keep |

**Form-only change or one format for every kind?** Neither. A form-only change covers less of the record form than today's renderer.
It would add a second representation that must be mapped back to the stored JSON, and a third validator. One format for every
kind repeats every gap at once. Only JSON-LD for shapes is a draw: net code about even, Q167 fixed in stored data rather than in
the writer and mapper, but alignment rules 30× slower and a designer rewrite if the shapes were edited directly.

## Scorecard, merged

| # | Point | JSON-LD (214) | LinkML (215) | shacl-form / ShEx (216) |
|---|---|---|---|---|
| 1 | Agreement with today's RDF | Records 26/26 isomorphic; shapes lossless (2,093 triples, byte-identical rewrite); vocabularies and ontologies are subsets of today's export (derived triples and headers stay in code). Dirty values change silently: `"ja"` → `false`, a bad gYear becomes invisible to SHACL. | Records: JSON Schema accepts 13/26 (`P4_has_time-span` renamed), context 0/26; shapes 128 results instead of 15. Vocabularies 5,159/9,860 triples (no language maps). | shacl-form: 1/26 records round-trip; loses 79 type triples, 28 names, every inverse triple. ShEx: same verdicts as pyshacl. |
| 2 | One check | No: both stay (rdflib drops unknown keys silently; dirty values must be stopped before typing). | No: adds a third rule set, English messages without codes. | No: each adds a third validator. |
| 3 | Alignment rules | As SHACL-SPARQL: same results, codes as annotation, **5.8 s against 0.19 s**; form rules stay Python. | None covered; all stay Python. | None covered; all stay Python. |
| 4 | Form designer | Unchanged if class forms stay the model; direct shape editing = designer rewrite. All KuR constructs survive. | No form for inverse/qualified steps, linked lists, bindings, number options, `conditional`, warnings, second language. | Renderer misses picker, linked lists, inverse steps, names, obligation levels, drill-down; shows raw IRIs (ADR-0023). |
| 5 | Code (lines) | Records grow (~+70 net plus frontend value shapes); profiles about even; vocabularies/ontologies −<100. | +~300, removes nothing that works. | shacl-form −670 / +1,200; ShEx removes nothing. |
| 6 | Dependencies | None (rdflib). | 70 packages, 129 MB (app today: 27, 64 MB); one shared lock. | 412 npm packages, +175 KB gzipped (+47 % main chunk); one maintainer. ShEx: alpha since 2021. |
| 7 | Speed | One record RDF 1.3 ms (today 3.8); 1,000 records 569 ms (today 219); SHACL equal. | Validator equal; generation 0.5 s per release. | shacl-form ~1 s per form load; PyShEx 2.8 s per record. |
| 8 | Frontend | API types unchanged; form must write `type`, `value`, `_app`. | Unchanged as backend target. | Bundle, `img-src data:` in CSP, theme subclass; data bypasses the typed client. |
| 9 | Change cost | Every stored record changes shape; example and seed records rewritten. Shapes: seeds unchanged. | Renaming `-` keys touches 13 of 26 examples. | Stored data unchanged only with a new RDF → JSON mapper. |
| 10 | Risks open | rdflib literal normalisation is global; pyshacl and ill-typed literals not surveyed. | Fast-moving generators. | Single maintainer, frequent majors. |

## Findings all three share (kept as follow-ups)
- **Q167 is a fault of our shapes, not of the format** (confirmed three times): a field with inner steps must constrain `rdf:value`,
  and the SHACL import must read that back. WP-215 showed the shape works.
- **Number options:** pyshacl and ShEx reject a stored `1.0` against the option "1" (WP-215, WP-216 cases) → Q170 (verify).
- **Nested warnings as a Violation** (`sh:node`) → Q169 (verify, already open).
- **Profile SHACL is enough for other tools to build a form** (shacl-form rendered labels, order, groups, options from it): a point
  for ADR-0019's exchange format.

## What the decision reshapes
- **WP-213 (two severity levels):** it already splits each field's shapes into a cardinality shape and a value shape, and it is the
  natural home for Q167 (the value shape on `rdf:value`), Q169 and Q170. The size stays M if the three are added as tasks. If not,
  they go in a separate S follow-up of WP-076 after 213.
- **206/211 (own and foreign by namespace), line 8 (form designer):** unchanged, because the class forms stay the model.
- **Clean-up:** delete `backend/spikes/` (JSON-LD and LinkML), the `spike` dependency group in `backend/pyproject.toml`, and the
  branch `spike/wp-216` (local; remote only if it was pushed, with approval).
