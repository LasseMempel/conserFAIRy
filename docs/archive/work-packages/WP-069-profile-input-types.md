# WP-069: Input types from the profile — date picker, yes/no, option lists (KuR `type` column)

Status: done

Tier: strong+review   ·   Depends on: WP-024, WP-046   ·   Size: M

## Goal
The input type of every record field is stated in the profile's SHACL with standard terms (SHACL core + DASH), and the form renders the
matching control: a date picker for date fields, a yes/no choice for boolean fields, a select or radio group for fixed option lists with
labels in de + en. The KuR seed takes the input types from the `type` column of the original scheme table (`fixtures/build/conceptsData.csv`).

## Background (how it works today)
The ontology never says which field is a date: a date is a modelling choice of the *profile* (ADR-0010: profile, not OWL). The profile
already carries it in SHACL, and the importer already derives the control from it (`core/services/importers/shacl.py`):
- **Value kind from SHACL core** (the semantic part): `sh:datatype xsd:date|xsd:gYear` → date, `xsd:decimal|xsd:integer` → number,
  `xsd:boolean` → boolean, `sh:in ( … )` → closed list, `sh:nodeKind sh:IRI` + `cfy:binding` → concept, `sh:class` → entity.
- **Control from DASH** (`dash:editor`, the de-facto SHACL form vocabulary; only where the default for the value kind is not enough):
  `dash:DatePickerEditor`, `dash:BooleanSelectEditor`, `dash:EnumSelectEditor`, `dash:TextAreaEditor`, `dash:AutoCompleteEditor`, `dash:DetailsEditor`.
  The W3C Data Shapes WG is working on SHACL 1.2 UI terms; when they are published, the importer maps them as well (no own `cfy:` widget terms).
- The KuR seed already gets `xsd:date` + `dash:DatePickerEditor` for all 10 date rows (`wertart = Datum`), and `sh:in` + `EnumSelectEditor`
  for units. **Gaps:** the `date` control is a plain text input with a placeholder (free text must stay possible, Q32: "1990er");
  the 4 yes/no rows are plain `xsd:string` text; `sh:in` options are shown by IRI local name (no labels, no literal options);
  `Erfassungszeitpunkt` (radio, 4 options) is three alternative paths.

`conceptsData.csv` `type` column (15 of 122 rows): `date` ×10 (all already `Datum` in `kur-mapping.csv`), `checkbox` ×4 with
`true-value: Ja` / `false-value: Nein` (BF6D19, A5C668, C9C527, BF3639), `radio` ×1 (A8ABBA Erfassungszeitpunkt: vor Eingriff, nach Eingriff,
zwischen Eingriff, Monitoring).

## Read first
`docs/import-formats.md` § SHACL profile (value kind, `sh:in`, `dash:editor`); `docs/domain-model.md` § Profiles and records (`widget`, `options`);
`docs/adr/0010-profile-shacl-validation.md`; `fixtures/build/README.md`; `fixtures/build/build.py` (`describe_leaf`, the WP-046 scheme join);
`backend/core/services/importers/shacl.py` (`EDITORS`, `DATATYPE_KIND`, `sh:in`), `exporters/shacl.py`, `profile_schema.py` (`scalar_schema`, `ui:options`);
`frontend/src/components/record-form/scalar-field.tsx`.

## Tasks
1. `build.py` reads `conceptsData.csv` (joined by `notation`, like `scheme.ttl` in WP-046) and parses the `type` JSON:
   `date` → must agree with `wertart = Datum` (else stop the build with the notation); `checkbox` → `sh:datatype xsd:boolean` +
   `dash:BooleanSelectEditor`; `radio` (A8ABBA) → choice field with four IRI options + `rdfs:label` de/en in the shapes (D3). An unknown `type` stops the build. Regenerate `kur-shapes.ttl`, profile version `0.3`.
2. Importer/exporter: `sh:in` with literals (D4) and `rdfs:label` (de + en) of `sh:in` members in the shapes graph → option labels;
   round trip unchanged otherwise. Domain model § Profiles and records: `options` gets labels (D4); `import-formats.md` updated.
3. Schema builder: `ui:options` with labels; boolean fields stay `type: boolean` (three states: true, false, not set).
4. Frontend controls: date (D1), yes/no (D2), option list as radio group up to 5 options, select above (D5); labels from `ui:options`.
5. Tests and seed counts updated (`tests_profiles.py`, record fixture regenerated).

## Acceptance criteria
- Re-running `build.py` gives `xsd:boolean` + `dash:BooleanSelectEditor` for the 4 yes/no rows; ontology file unchanged.
- In a KuR record, every date field shows a calendar that writes `YYYY-MM-DD`, and typing `1990er` still saves (with the `value.format` warning).
- A yes/no field starts as "not stated" and stores `true`, `false` or nothing; "Nein" is exported as `false`, not left out.
- Option lists show labels in the UI language; the stored value is the option IRI (or literal).
- Profile export → import round trip identical.

## Out of scope
Widget editing in the profile editor (WP-022), units as concepts, conditional visibility ("bedingte Pflicht" rules).

## Decisions (human, 2026-11-10)
- **D1 Date control:** text input + calendar button (shadcn `calendar`, new dependency `react-day-picker`); free text stays allowed (Q32).
- **D2 Yes/no:** `xsd:boolean` + `dash:BooleanSelectEditor`, three states Ja / Nein / not stated. **Default is "not stated"**: no
  default value, nothing stored (key absent) and nothing exported until the user picks Ja or Nein.
- **D3 Erfassungszeitpunkt (A8ABBA):** a plain choice field like D2, no extra vocabulary project. The four options are defined **inside
  the profile**: IRIs in the shapes namespace (`kur-shapes` file, e.g. `…/shapes/erfassungszeitpunkt-vor-eingriff`) with `rdfs:label`
  de + en, listed in `sh:in` (D4). Labels: `vor Eingriff` / before intervention, `nach Eingriff` / after intervention,
  `zwischen Eingriff` / during intervention, `Monitoring` / monitoring. One path; the three alternative CRM paths are replaced.
  Profile authors give options labels in any language in the shapes (and later in the profile editor, WP-022).
- **D4 Option values:** `options` (the allowed values of a choice field, from `sh:in`) becomes a list of `{value, label}`: IRI values take
  their label (de + en) from `rdfs:label` in the shapes graph, literal values (allowed for imported shapes) are their own label. The UI shows labels, never IRI tails.
- **D5 Radio vs select:** one choice component; a rendering rule picks the control: ≤ 5 options → radio group, more → select. Yes/no is
  the same component with Ja / Nein / not stated. Not a profile term.
- **D6/D7:** `build.py` reads `fixtures/build/conceptsData.csv`; the file is committed with this package; done in this batch.

## Human steps
None (the implementer commits `fixtures/build/conceptsData.csv`).

## Review
2026-11-10, Claude Opus 5.5 (batch review WP-069/WP-070, diff `reviewed..HEAD`).
- Scope, decisions D1–D7, acceptance criteria (seed counts, `Nein` exported as `false`, round trip, calendar + `1990er`), docs: ok.
  New dependency `react-day-picker` named (D1). Option values validated (`SafeText`, IRIs for uri/concept); labels are text in React only.
- **F1 (fixed)** `frontend/src/components/record-form/choice-field.tsx:40`, `backend/core/services/record_validation.py:79`: literal
  options on number fields (allowed for imported shapes, D4: `sh:datatype xsd:integer ; sh:in ( 1 2 )`) were stored as the string `"2"`,
  so the form refused to save (type error), and a number value never matched its string option (`value.option` warning). Fix: the
  choice field stores numbers for number fields (`kind` prop instead of `boolean`); the validator compares numbers numerically. Tests:
  `test_number_values_match_literal_options_numerically`, vitest "number options store numbers" (fixture field `Grade`); both fail on the old code.
- Note (not fixed, fixture text only): `fixtures/build/kur-mapping.csv` row A8ABBA still describes the three replaced P183/P10 paths in
  `pfad_wisski` and `anmerkung`; update when the seed is next regenerated (the `anmerkung` may flow into the seeds).
- Note: the importer silently drops `sh:in` members whose kind does not fit the field (IRIs on a datatype field, literals on an IRI
  field) instead of reporting them as unsupported; harmless for KuR, worth a line in the import report later.

Verdict: **pass** (after F1).
