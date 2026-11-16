# WP-134: Profiles as class forms

Status: done

Tier: strong+review   ·   Depends on: WP-024, WP-025   ·   Size: M (one commit series)

## Goal
A profile holds a list of class forms (fields, groups, word, identifier field, vocabulary defaults per class) and a default class
instead of one `root_class` + `fields` tree; every reader of profile content (API, releases, upgrades, SHACL writer and importer, record
service, designer) reads the new shape. Records still use only the default class form (more classes: WP-148).

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3, Consequences; `docs/domain-model.md` § Profiles and records;
`backend/core/models/profiles.py`; `backend/core/schemas/profiles.py` (`ProfileContent`); `backend/core/services/profiles.py`
(`ProfileService`); `backend/core/services/exporters/shacl.py` (`ShaclProfileWriter`, `ProfileSource`);
`backend/core/services/importers/shacl.py`; `frontend/src/hooks/use-profile.ts`.

## Seams
- Release snapshots (`services/releases.py`): a profile release snapshots `class_forms` + `default_class`; `tests_releases.py`.
- Upgrades (`UpgradeCheck.profile_uses`): every class of every class form and its fields count as used; `tests_upgrades.py`.
- Records (`PinnedProfile` in `services/records.py`): reads the default class form only; `tests_records.py` unchanged in meaning.
- Record export (`RecordExportService.shapes`, `RecordRdfWriter`): the writer emits one root shape per class form, each keeping
  `sh:targetClass`; `tests_exports.py`.
- SHACL import (`importers/shacl.py`, `importers/profile.py`): a file still yields one class form (multi-shape import: WP-142);
  `tests_profiles.py` round trip.
- Frontend designer and start form: generated client types change (`make api`); designer edits the default class form;
  `profile-designer.test.tsx`, `start-form.test.tsx`.
- Seeds: `seed_cidoc`/KuR import and `seed_example` go through the importer and the record service; `tests_demo.py`.

## Tasks
1. `core/schemas/profiles.py`: `ClassForm` (class, word, identifier_field, fields, groups, vocabulary_defaults) and `ProfileContent` =
   `{class_forms, default_class}`; rules: class unique, `default_class` is one of them, `identifier_field` names a field of that
   class form, word URI-safe (`[a-z0-9-]`, max 40, may be empty) and unique per profile (D6).
2. `Profile` model: `class_forms` (JSONB), `default_class`; drop `root_class`, `fields`, `groups`; schema migration only (D2).
3. `ProfileService`: `validate`, `create`, `start` (creates the first class form, word from the class label), `update` (full
   replacement of `class_forms`, revision lock unchanged), `derive`, `describe`; `VocabularySourceService.fix_ambiguous` per class form.
4. Readers: `releases.py` snapshot, `upgrades.py` (`profile_uses` over all class forms), `PinnedProfile` (default class form),
   `RecordRdfWriter` (tree of the default class form), `ShaclProfileWriter` (one root shape per class form; `cfy:rootShape` per class
   form, `cfy:word`, `cfy:identifierField`), importer → one class form.
5. API schemas (`schemas/profile_api.py`, `api/profiles.py`): `PUT` takes `class_forms`; `make api`.
6. Frontend: `use-profile.ts` and the designer read and write the default class form (no new UI; class form list is WP-156).
7. Update `core/testing/` profile factories and the tests that build profiles; `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- `GET /api/projects/{slug}/profile` returns `class_forms` and `default_class`; no `root_class`/`fields` keys remain in the API.
- A `PUT` with two class forms of the same class, an unknown `default_class` or an `identifier_field` that is no field → 422 with codes.
- A profile release snapshot holds `class_forms`; derive copies them.
- The SHACL export of a two-class-form profile has two shapes with `sh:targetClass`; a one-class-form profile round-trips losslessly.
- `make demo` loads; the KuR form is one class form.

## Tests required
Schema validation rules (each refusal code); service create/update/derive/start; snapshot; upgrade check over two class forms; SHACL
export of two class forms and one-form round trip; profile endpoints keep their permission tests (allowed and denied); designer vitest.

## Out of scope
Records of other classes, addresses (WP-148); `ResourceLink` rows (WP-155); designer UI for class forms and modes (WP-156); SHACL import
of several node shapes and KuR mapping (WP-142); word/identifier field choice in the designer (WP-136).

## Review focus
Every reader of `snapshot["profile"]` uses the new keys (grep `root_class`, `"fields"`); import still refuses non-http(s) classes (Q87);
`PUT` cannot set `ontology_release` or `derived_from`.

## Decisions
Batch Things slice, approved by the human 2026-11-15 ("Set ready"; D1: the split into 134, 148, 155, 135, 156).
- D2 (human 2026-11-15): no backward compatibility; schema migration only, no data migration, no reader for old release snapshots; dev DB reset after the batch.
- D6 (human 2026-11-15, as recommended): word `[a-z0-9-]`, max 40, may be empty, unique per profile; default from the class label.

## Human steps
After the batch: `make db-reset && make demo` (no data migration, D2).

## Result
Done 2026-11-16. Shared helpers: `core.schemas.profiles.class_form`/`one_form`/`word_for`, `Profile.default_form`,
`ProfileTree.field_keys` (identifier field = `/`-joined record key path, written into the domain model); tests use
`core.testing.profiles.set_fields`/`validated_form`, frontend `lib/class-forms.ts` and `oneForm`/`savedFields` in `src/test/fixtures.ts`.
Choices made in the package (for the review): an empty word may repeat (only set words must be unique); a default word that another
form already has stays empty; SHACL group IRIs are shared across class forms (several forms with the same group id share one
`sh:PropertyGroup`); a file with several `cfy:rootShape` is refused on import until WP-142. Seeds: no seed file changed; the KuR form
imports as one class form with word `documentation-record` (English label first).

## Review
2026-11-16, reviewer: Claude (Opus 5.5), fresh session; diff `reviewed..7f02ac1` (checklist 1–12).
- Scope, acceptance criteria and tests: met; `make tested` covers the batch. Review focus: no reader of `root_class`/`fields` is left
  (`rg` over backend and frontend); `ProfileUpdate` takes only `class_forms`/`default_class` and `ClassForm` forbids extra keys, so
  `PUT` cannot set `ontology_release` or `derived_from`; the importer still refuses a non-http(s) `sh:targetClass` (`ClassForm.class_`
  is `HttpUri`; `tests_audit.py::test_root_class_must_be_an_iri`); `cfy:word`/`cfy:identifierField` from a file go through `ProfileContent`.
- Seams looked at: `releases.py` snapshot and publish gate, `upgrades.profile_uses`, `connections._bound` (class forms + vocabulary
  defaults), `ShaclProfileWriter`/`ProfileSource`, `importers/shacl.py` and `importers/profile.py`, `api/profiles.py` schema endpoint.
- The judgement calls (shared group IRIs, one `cfy:rootShape` per file until WP-142) are fine for this slice.
Verdict: **pass**.
