# WP-218: KuR seed SHACL in the WP-213 layout; URI and term fields with parts

Status: done   <!-- ready set by the human 2026-11-26 ("mark them as ready") -->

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
- `build.py`: `describe_leaf` returns the value rules; `value_shapes`/`value_shape`/`blank_shape` write them beside the field's shape
  as `ShaclProfileWriter` does (Violation, term fields Warning; qualified steps via `sh:not` in `sh:qualifiedValueShape`). Counts and
  severity by obligation stay on the field's shape. `kur-shapes.ttl` regenerated (byte-reproducible). Per-field constraint diff before
  and after (154 field keys): no constraint lost or added, only severities moved (e.g. `xsd:string` on recommended fields Warning →
  Violation, the three mandatory term fields' `sh:nodeKind sh:IRI` Violation → Warning). Snapshot test unchanged and green.
- `ShaclProfileWriter._address_shapes` (Q172 b): URI/term field with parts: `rdf:value` must be an IRI (Violation); blank node
  without value = missing by obligation; term field free text (blank node with `rdfs:label`) = Warning. Same in `build.py` (no seed
  field has parts, so the seed output is unchanged by it).
- Found while testing: the record writer dropped the free text of a term field with parts (a dangling labelled node, the field's
  node empty), so the new missing check called it missing (Violation for mandatory, the validator says warning). The writer now
  makes the free-text node the field's node (`exporters/records.py`, one line).
- `RecordExportService.for_records` split out of `shapes` (same transform), used by the seed test.
- Tests: `tests_severity.py` (URI field with parts: optional / mandatory / recommended / non-address / address; term field with
  parts: free text, no term; no plain IRI rule; round trip with qualified URI and term fields with parts); `tests_demo.py` (pyshacl on
  `kur-shapes.ttl` = app levels on every example record, plus one intervention with free text; fails on the old seed). Section
  results are read through their `sh:detail` there (Q172 a, later).
- New Q174 (choices on a URI field with parts). `exporters/shacl.py` is at 300 lines: the next addition needs a split first.

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- Seed change was announced and decided (Q171, human 2026-11-26); `build.py` regenerates `kur-shapes.ttl` byte-reproducibly; the
  thesaurus and CRM files are untouched (`check_rules.py`). Snapshot test of the seed profile unchanged.
- The record writer change (free text of a term field with parts names the field's node) is covered by `tests_severity.py`
  and `tests_demo.py` (pyshacl on the seed = app levels on every example record).
- `exporters/shacl.py` is at the 300-line limit, noted in the Result; the next change there splits it first.
- Verdict: **pass**.
