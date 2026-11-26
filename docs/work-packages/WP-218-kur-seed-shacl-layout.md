# WP-218: KuR seed SHACL in the WP-213 layout; URI and term fields with parts

Status: ready   <!-- ready set by the human 2026-11-26 ("mark them as ready") -->

Tier: strong+review   ·   Depends on: WP-213   ·   Size: S (one commit series)
<!-- +review: `core/services/importers/` is read back by the seed import test; the exporter change sits next to it. -->

## Goal
The KuR seed file `fixtures/seeds/kur-shapes.ttl` writes value rules in their own shapes like `ShaclProfileWriter` (Q171), so an
outside validator agrees with the app. A URI or term field with parts reports a missing own address by its obligation and a
value that is not an address always as a violation, the same as the record validator (Q172 b).

## Read first
`docs/import-formats.md` § SHACL profile (bullet "Value shape"); `docs/adr/0010-profile-shacl-validation.md` § Decision;
`fixtures/build/build.py` (`emit`, `describe_leaf`, `annotate`); `fixtures/seeds/README.md`;
`backend/core/services/exporters/shacl.py` (`_value_shapes`, `_value_shape`); `backend/core/services/record_validation.py`
(`_walk`); `backend/core/tests_severity.py`; `docs/open-questions.md` Q171, Q172.

## Seams
- Seed import: `core/tests_profiles.py::test_seed_profile_installs_the_kur_standard_profile` (snapshot unchanged: same fields,
  kinds, obligations, choices, nothing unsupported).
- Example project (`fixtures/examples/`, `make demo`): records unchanged; `core/tests_demo.py`.
- Byte-reproducible seed (Q109): `build.py` run twice gives the same file.

## Tasks
1. `build.py`: counts and severity by obligation on the field's shape; `sh:datatype`/`sh:nodeKind`/`sh:class` (term)/`sh:in` in a
   value shape on the same path (Violation, term fields Warning); qualified steps via `sh:qualifiedValueShape [ sh:class C ; sh:not
   [ … ] ] ; sh:qualifiedMaxCount 0`; own literal values of fields with parts on `rdf:value`. Regenerate `kur-shapes.ttl`.
2. `ShaclProfileWriter` and the KuR generator for URI/term fields with parts: "missing" = a blank node without `rdf:value`
   (severity by obligation, only when mandatory or recommended); "not an address" = a value node with `rdf:value` (Violation);
   no plain `sh:nodeKind sh:IRI` on such a field. Import reads it back (round trip).
3. Close Q171 and Q172 (b) (move to `docs/archive/decided-questions.md`; Q172 (a) stays open as "later"); `docs/STATUS.md`,
   `CHANGELOG.md` (name the seed change).

## Acceptance criteria
- pyshacl on the example records with the regenerated `kur-shapes.ttl` gives the same levels as the app's completeness check.
- The KuR seed import snapshot is unchanged.
- An optional URI field with parts and no own address gives no issue in either report; a mandatory one gives a violation in both;
  a non-address gives a violation in both.

## Tests required
Seed: pyshacl levels on the seed file = app report on the example records; Q172 (b): optional / mandatory / non-address, export
and import round trip (in `tests_severity.py`).

## Out of scope
Q172 (a): sections as nested `sh:property` (later, human 2026-11-26). Editing the thesaurus or the CIDOC CRM files.

## Review focus
No constraint of the old seed file is lost (diff the constraints per field before and after); the snapshot test stays unchanged.

## Decisions
- D1 **Decided (human 2026-11-26): adapt the seed (Q171); Q172 (b) in this package, Q172 (a) later; queue line 3, after the
  meeting on 2026-11-27.**

## Human steps
None.

## Result

## Review
