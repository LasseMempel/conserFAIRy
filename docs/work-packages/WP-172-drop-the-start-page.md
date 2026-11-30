# WP-172: A form has no start page

Status: done

Tier: strong+review   ·   Depends on: WP-156   ·   Size: M (one commit series)

## Goal
A form has no page marked "first" any more (Q130 b, human 2026-11-17): `default_class` leaves the profile, its API, the SHACL
exchange and the record form service; "New record" lists every page of the form, and a new form still starts with the class
the person picks (as its first page, nothing more).

## Read first
- `docs/domain-model.md` § Profiles and records (`Profile`)
- `backend/core/schemas/profiles.py` (`ProfileContent`, `class_form`, `one_form`), `backend/core/schemas/profile_api.py`
  (`ProfileOut`, `ProfileStartIn`, `ProfileUpdate`)
- `backend/core/services/profiles.py` (`validate`, `start`, `update`, `derive`), `backend/core/services/record_forms.py`
  (`PinnedProfile`)
- `backend/core/services/exporters/shacl.py` (`ordered`, header), `backend/core/services/importers/shacl.py` (`defaultShape`)
- `frontend/src/lib/forms-draft.ts` (`FormsDraft`), `frontend/src/components/records/new-record-menu.tsx`,
  `frontend/src/lib/record-classes.ts`
- `fixtures/build/build.py` (header of the shapes file)

## Seams
- Releases snapshot `class_forms` + `default_class` (`ReleaseService`): new snapshots lose the key; `PinnedProfile`, the SHACL
  writer of a release and `class_form()` read snapshots — `tests_profile_roundtrip.py`, `tests_exports.py`.
- Record API without `class` (`records/schema`, create): today the default class; afterwards `class` is required — `tests_records.py`,
  `tests_record_classes.py`.
- Derive and ontology move copy the content (`ProfileService.derive`, `move`) — `tests_profiles.py`.
- Import report keys (`report-keys.ts`, `shacl.py` report) — `tests_profile_start.py`, import dialog tests.
- Designer: the active page tab started on the default class (`use-designer-copy.ts`, `class-form-tabs.tsx` badge) —
  `class-forms-designer.test.tsx`.

## Tasks
1. Model and schemas: drop `Profile.default_class` (migration), `ProfileContent.default_class`, the `profile.default_class_unknown`
   check, `class_form()`'s default (callers name the class), `one_form()` without it; `ProfileOut`/`ProfileUpdate` without it.
   `ProfileStartIn.default_class` becomes `class_` (alias `class`): the class of the first page only.
2. `PinnedProfile`: no default; `form(None)` is 422 `record.class_unknown`; `choices()` in the form's page order (D2).
   Record create and `records/schema` require `class`.
3. Drop `GET profile/schema` (unused by the screen, Q157: D3) and its tests; `make api-check`.
4. SHACL: the writer writes no `cfy:defaultShape` and orders root shapes by page order; the reader ignores the term (no note).
5. Frontend: `FormsDraft` without `defaultClass` (pages in stored order, the designer opens on the first); badge "start form"
   and its i18n keys go; `form-base-field` sends `class`; `NewRecordMenu` per D1; `records/new` without `?class=` shows the page
   chooser of D1 instead of a default form.
6. Seeds (Q109, announced in the batch list): `build.py` writes no `cfy:defaultShape` (KuR profile regenerated);
   `fixtures/examples/kulturerbe/kulturerbe-formular.ttl` without it; `domain-model.md` row updated.

## Acceptance criteria
- `PUT profile` with `default_class` is 422 (extra field); a profile, its release and its SHACL export hold no default class.
- `POST …/records` without `class` is 422 `record.class_unknown`.
- Records page: "New record" offers every page of the form; with one page it opens that page's form directly.

## Tests required
- Backend: profile validate/update/start/derive without the field; SHACL round trip (KuR) still equal; records without `class` 422;
  `profile/schema` gone (404 or route test removed, named in the summary); permission tests of the changed endpoints still allowed
  and denied (owner vs viewer on `PUT profile`, `POST profile`).
- Frontend: `new-record-menu` (several pages, one page), `RecordPage` new without class shows the chooser, designer opens on the
  first page.

## Out of scope
The order of pages as a designer feature (drag to reorder); the designer tree (WP-229).

## Review focus
`ProfileStartIn` rename keeps the length and URI checks; no reader of a snapshot still expects `default_class`
(`rg default_class` is empty outside migrations).

## Decisions
- D1 **"New record" without a start page.** Today the page shows one main button "New <first page>" and an "Other kinds" menu.
  (a) one main button "New record ▾" that opens the list of all pages (with one page: "New <that page>" directly); `records/new`
  without a page shows the same list as a small page; (b) keep a main button for the first page in the form's order (the start page
  by another name). Recommendation (a): no page is preferred, one primary button stays (ADR-0023). **Decided 2026-11-30 (human): (a).**
- D2 **Order of the pages** in that list, the designer and the SHACL file: (a) the order in which pages were added (stored order);
  (b) alphabetical by name. Recommendation (a): KuR keeps the generator's order (Objekt, the hub, first); alphabetical can come with
  drag-to-reorder later. **Decided 2026-11-30 (human): (a).**
- D3 **`GET profile/schema`** (Q157): only tests call it; the record form uses `records/schema?class=`. (a) drop it here;
  (b) keep it with a required `class`. Recommendation (a): no reader, less API to secure. **Decided 2026-11-30 (human): (a).**

- D4 **Page order in the SHACL file** (taken while implementing, confirmed by the human 2026-11-30): an RDF graph keeps no order, so without an
  order term a re-import (and the KuR seed) would list the pages by shape IRI, i.e. alphabetically, against D2. The writer puts
  `sh:order` (0, 1, …) on each root shape, the reader sorts root shapes by it, then by IRI (files without it: IRI order). Standard
  SHACL term, no new `cfy:` term; the generator orders the KuR pages with the object (the hub) first, then in table order.

## Human steps
None.

## Result
Done as specified, plus D4. `profile/schema` route tests removed (`tests_profile_schema.py` `TestApi`: now asserts 404). Tests that
created records without a class now name it (`DOC` = the `GOOD` profile's page in `core/testing/records.py`, `OBJ` for `things`).

## Review
2026-11-30, batch review (Claude Opus 5.5, fresh session) of `reviewed..HEAD`.
- Scope, acceptance criteria, tests: all tasks done; D1–D4 as decided. `make tested` confirms the batch-end run covers this code.
- Review focus: `ProfileStartIn.class_` keeps `HttpUri` (length and URI checks) and now forbids extra keys (`default_class` is
  422, `tests_profile_start.py`); `rg default_class` outside migrations, archive and tests asserting its absence is empty.
- Permissions: changed endpoints (`POST`/`PUT profile`, record create, `records/schema`) keep their allowed/denied tests; the
  dropped `GET profile/schema` answers 404 (test kept as `TestApi`).
- Seams looked at: `ReleaseService` snapshot, `PinnedProfile` (`find`, `form`, `choices`), `class_form()` callers, SHACL writer
  and reader (`sh:order`, `HANDLED_HEADER` keeps `cfy:defaultShape` so older files import without a note), `seed_example`,
  `report-keys.ts`, `use-designer-copy.ts`, `record-editor.tsx` (`records/new` without `class` shows the chooser,
  an unknown class the existing "no page" message), `newRecordPath` callers (all name a class; typecheck).
- UI text: "New record" / "Neuer Datensatz" and the chooser follow the glossary; one primary button stays.
- Findings: none.
Verdict: **pass**.
