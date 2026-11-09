# WP-017: Profile → JSON Schemas, UI schema and SHACL export

Status: ready

Tier: strong   ·   Depends on: WP-016   ·   Size: M

## Goal
For every profile the backend serves a structure schema, a conformance schema (ADR-0017), a UI schema and a SHACL profile file; importing the
exported SHACL gives the same profile (round trip).

## Read first
`docs/adr/0017-*.md`, `docs/adr/0019-*.md`, `docs/adr/0010-*.md`, `docs/adr/0021-*.md`; `docs/domain-model.md` § Profiles and records,
§ Resource data format; `docs/import-formats.md` § SHACL profile; `backend/core/services/profiles.py`, `backend/core/services/importers/shacl.py`,
`backend/core/services/sources/bindings.py`.

## Tasks
1. `core/services/profile_schema.py: ProfileSchemaBuilder` → `structure()`, `conformance()`, `ui()` (JSON Schema 2020-12). Value shapes from `value_kind`;
   concept values in the three variants of ADR-0021 (`oneOf`); inline → nested objects; intermediate steps → nested objects keyed by property;
   `reference` → `{"ref"|"uri"}`; repeatable → arrays; `options` → `enum`.
2. `core/services/record_validation.py: RecordValidator` (`jsonschema`, approved): `check(profile, data, bindings)` raises on structure errors
   and returns `issues` (ADR-0017 levels): mandatory missing → `warning`, recommended missing → `info`, free text → `warning` (`concept.free_text`),
   outside the binding → `warning` via `BindingChecker` (`binding.outside`), unverified URI → `info`.
3. `core/services/exporters/shacl.py: ShaclProfileWriter` (rdflib) writing the format of `docs/import-formats.md § SHACL profile`, incl. the ADR-0010
   severity mapping and `cfy:` annotations.
4. API `GET /api/projects/{slug}/profile/schema?kind=structure|conformance|ui` and `GET …/profile/shapes.ttl`, cached by project `revision`
   (profile writes bump it).

## Acceptance criteria
- Both JSON Schemas of the KuR profile validate as JSON Schema 2020-12; an empty record passes `structure` and yields one warning per mandatory field.
- A wrong value shape (a number where a concept value is expected) is a structure error; free text in a concept field is a warning only.
- Round trip: import → export → import yields identical `fields` and `groups` (KuR seed and small fixtures).
- `pyshacl` (dev dependency, approved) accepts the exported file as valid SHACL (shapes graph checked against the SHACL-SHACL shapes).

## Tests required
Builder unit tests per field kind, validator tests (block vs warn, the three concept variants), round-trip tests, permission tests for both endpoints.

## Out of scope
Frontend rendering (WP-024), record export and SHACL validation of records (WP-025).

## Human steps
None.
