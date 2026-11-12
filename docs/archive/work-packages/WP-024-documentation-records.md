# WP-024: Documentation project — pin profile, records API, record list and generated form

Status: done

Tier: strong   ·   Depends on: WP-012, WP-017, WP-019, WP-023, WP-046   ·   Size: L

## Goal
A documentation project pins a profile release, and its members create, edit and delete records through a form generated from that
release (own renderer, ADR-0003). Saving is blocked only by structure errors; conformance problems are stored as `issues` and shown as
badges in the record list and as hints in the form (ADR-0017). The form shows the important fields first and merges concurrent edits.

## Read first
`docs/adr/0003-ontology-profile-record.md` § Decision; `docs/adr/0017-record-validation-warn-not-block.md`; `docs/adr/0021-free-text-concept-values.md`
§ Decision; `docs/adr/0022-inline-depth.md`; `docs/domain-model.md` § Resources and links (`Resource`), § Resource data format, § Profiles and records,
§ Roles and permissions, § Identifiers (records); `docs/archive/spikes/wp-019.md` § Recommendation; `frontend/src/spikes/form/` (prototype B);
`backend/core/services/profile_schema.py`, `record_validation.py`, `profiles.py` (`pin`), `resources.py` (write path, revision),
`sources/internal.py` (pg_trgm search as a pattern); `frontend/src/components/vocabulary-picker/` (props, `types.ts`);
`frontend/src/components/project/project-tabs.ts`.

## Tasks
Backend
1. `core/services/records.py: RecordService`. Records are `Resource` rows (`type` = profile root class, `local_id` = UUID4, `data` = nested
   JSON keyed by the profile's path steps, `issues`): `list`, `get`, `create`, `update`, `delete`. Every write validates against the **pinned
   release's** profile snapshot with `RecordValidator` (structure error → 422 with JSON pointers; issues stored) and bumps `Project.revision`.
   Writes need `can_edit`; no pinned profile → 409. Delete only while no release contains the record, otherwise 409.
2. Reference values (D4): `ProfileSchemaBuilder` `$defs.reference` gains a third variant `{"identifier": "<text, 1–200>"}` (a local or legacy ID
   such as `X878732`); `RecordValidator` reports it as `info` (`reference.identifier`). Domain model § Resource data format is already updated.
3. Identifier suggestions (D4): `GET /api/projects/{slug}/records/identifiers?class=<IRI>&q=` returns identifiers already used in this
   project's reference fields with that `target_class`, ranked by pg_trgm similarity (min. 2 characters, limit 20; computed from `data`,
   no new table). Read permission as the record list.
4. Optimistic locking (D7): `PUT` carries the `updated_at` the client loaded; a newer row → 409 whose body includes the current record
   (`data`, `updated_at`), so the client can merge without another request.
5. Pin (D3): `ProfileService.pin` re-validates every record of the project against the new release in the same transaction. Records with
   structure errors → 409 listing them (id, label, first error), nothing changes. Otherwise the stored `issues` of every record are recomputed
   (record `data` is never transformed).
6. API `core/api/records.py`: `GET/POST /api/projects/{slug}/records` (paginated, `?issues=warning|info|none`), `GET/PUT/DELETE
   /api/projects/{slug}/records/{id}`, `GET /api/projects/{slug}/records/schema?kind=structure|conformance|ui` (from the pinned release, ETag by
   release id), task 3. `RecordOut`: `id`, `data`, `issues`, `label` (D5), `created_by`, `created_at`, `updated_at`. `make api`.

Frontend
7. `src/components/record-form/`: the spike renderer (prototype B) promoted and completed for every construct `ProfileSchemaBuilder` emits:
   text, textarea, number, date, checkbox, select (`ui:options`, IRIs shown by local name), uri, text_or_uri, concept (`VocabularyPicker`),
   reference (D4: record of the target class, URI, or identifier with suggestions from task 3), inline sections, repeatable steps (add/remove),
   intermediate steps (`ui:step`), `@value` nodes, groups (`ui:groups`) as a section navigation, drill-down beyond inline level 3 (ADR-0022).
   One test per construct. Full page, not a dialog. `src/spikes/form/` is deleted afterwards.
8. Obligation filter (D8): by default only `mandatory` and `conditional` fields are shown; `recommended`/`optional` fields collapse per section
   behind "show N more fields". A filter bar above the form toggles the four levels (remembered per browser, `localStorage` with try/catch).
   Fields that hold a value and fields with a structure error are always shown. A section is shown when any shown field is inside it.
9. Validation in the browser with ajv over both schemas: structure errors at the field and Save disabled; conformance hints (`role="note"`)
   next to the field, plus the stored `issues` after save. Explicit Save, no autosave; unsaved changes prompt before leaving the page.
10. Three-way merge on 409 (D7, `src/lib/record-merge.ts`, pure functions): base = the loaded record, mine = the form state, theirs = the 409
    body. Units are leaf values by JSON pointer, and each repeating array counts as one unit. Units changed on one side only are taken from
    that side; units changed on both sides to different values are conflicts. No conflict → the merged state replaces the form, with a notice
    "merged with changes by someone else — review and save". Conflicts → a dialog lists each one (field label, mine, theirs) to pick a side,
    then the same notice. The user always saves explicitly.
11. Documentation tabs (`project-tabs.ts`): `records`. The overview shows the pinned profile (title, version) with a "Pin profile" dialog for
    owners (visible profile projects with releases → version; 409 list from task 5 shown). Routes `/p/:slug/records`, `/p/:slug/records/new`,
    `/p/:slug/records/:id`.
12. Record list: label (D5), issue badges (warning/info counts), updated, created by; issue filter; "New record" for editors (disabled without a pin).
13. Hooks in `src/hooks/use-records.ts` over the generated client; i18n de + en for every string.

## Acceptance criteria
- With the seeds: a documentation project pins KuR `0.2`; an empty record saves with one warning per mandatory field; filling one and saving
  removes that warning. The form initially shows only mandatory and conditional fields.
- A wrong value shape sent directly to the API → 422; the form cannot produce it (Save disabled on structure errors).
- A concept field filled via the picker stores `{uri, label}`; free text stores `{text, lang}` and shows a warning badge.
- A reference filled with `X878732` stores `{identifier: "X878732"}`; in a second record, typing `X8787` suggests it.
- Two sessions edit different fields of one record: the second save gets 409, the form merges and saves both changes. Same field: the conflict
  dialog appears; no input is lost in either case.
- Re-pinning to a release whose structure a record violates → 409 with that record listed; pin unchanged.
- Viewer: list and form read-only; anonymous on a private project: 404.

## Tests required
Backend: service tests (create/update/delete, structure 422 vs issues, no pin 409, released record delete 409, lock 409 with body, re-pin
check and issue recompute, identifier variant, identifier suggestions ranking and class filter), permission tests for every endpoint
(viewer/contributor denied writes, editor allowed, owner-only pin, non-member 404). Frontend: one test per form construct, obligation filter
(default, toggles, filled fields stay visible), Save disabled on structure error, hint disappears when filled, merge unit tests (one-sided,
both sides equal, conflict, arrays as units), conflict dialog, list badges and filter, pin dialog. e2e: extend the setup flow — pin KuR, create
a record, see the warning count drop.

## Out of scope
Export and SHACL report (WP-025), binding overrides (WP-064), record graph view (WP-042), CSV (WP-041), `ResourceLink` rows for records (D6,
later with WP-042), separate entity records for referenced things and PIDs for local IDs (Q41, backlog), migrating records to a changed profile
beyond re-validation (Q43), soft edit locks, autosave.

## Decisions (2026-11-10, Q40)
D1 one package (size L); records are `Resource` rows with nested JSON `data`, validated by the generated JSON Schemas (the profile is dynamic,
so no Pydantic model per record type). D2 validation against the pinned release. D3 re-pin re-validates: structure errors refuse the pin, otherwise
issues are recomputed, data untouched. D4 references: existing record of the target class, URI, or free identifier (`{identifier}`, info only)
with fuzzy suggestions from the project. D5 list label = the value of the first field in profile order that is a non-repeating `text` field
outside any inline section and outside any repeating step (KuR: "Datensatzkennung"); empty → "Record" + the first 8 characters of the UUID.
D6 no `ResourceLink` rows for records yet. D7 explicit save, optimistic lock, client-side three-way merge. D8 obligation filter in the MVP.

## Result (2026-11-10)
- The renderer keeps its own state instead of react-hook-form: record keys can contain `.` and `/` (full-IRI fallback keys), which
  react-hook-form's dot-path names cannot hold. ajv runs the 2020-12 dialect without format validation, as the backend's jsonschema.
  `react-hook-form` and `ajv-formats` were removed from `package.json`; shadcn `select` (WP-045) and `checkbox` added (both in `radix-ui`).
- `updated_at` is compared at millisecond precision: the API serializes datetimes with milliseconds, so a full-precision compare
  would reject every browser save.
- Unsaved-changes prompt: see the follow-up below (the first version missed browser back/forward).
- Identifier suggestions scan the project's records in Python and rank with pg_trgm; fine for MVP sizes, an index can come with WP-048.

## Follow-up (2026-11-10, decided by the human after the batch)
- **Leave dialog:** the app runs on a data router (`createBrowserRouter`, `main.tsx`; `App` keeps its `<Routes>` under one catch-all
  route), so `useBlocker` intercepts every in-app navigation incl. browser back/forward and shows "Leave without saving?"
  (`hooks/use-unsaved-changes-guard.ts`, `components/unsaved-changes-guard.tsx`); tab close/reload keep `beforeunload`.
- **Browser draft:** unsaved form data is kept in `localStorage` per record (`lib/record-drafts.ts`, `hooks/use-record-draft.ts`) and offered
  ("Restore" / "Discard") when the record is opened again; saving or deleting clears it. Nothing is sent to the server (no autosave).
- **Stable keys** for repeated entries (`record-form/use-item-keys.ts`), so removing a middle entry does not move widget state.
- **Record keys:** two sibling properties with the same local name get `name~2`, `name~3` instead of the full IRI, so keys never contain
  `.` or `/` (domain model § Resource data format). react-hook-form stays out (decided: own state; revisit only if typing in a full KuR form lags).

## Review
2026-11-10 · Claude Opus 5.5 (batch WP-046/024/025/045 incl. the WP-024 follow-up; diff since `reviewed`; `docs/review-checklist.md`) ·
`make test` green before and after the fixes. None of the four packages has a `review` tier; the human asked for the batch review.

1. **Fixed** — `backend/core/services/profile_schema.py:25`: `{ref}` had no length limit (ADR-0018), unlike `uri` and `identifier`.
   Now `maxLength: 2000`; frontend fixture regenerated. Test: `test_reference_ids_have_a_length_limit` (fails on the old code).
2. **Fixed** — `frontend/src/lib/record-drafts.ts`: browser drafts outlived logout, so the next person on a shared browser was offered the
   previous person's unsaved record data (and it stayed readable in `localStorage`). `RecordDraftStore.clearAll()` now runs in `useLogout`
   (`frontend/src/hooks/use-session.ts`). A draft is therefore lost when someone logs out with unsaved changes (logout is no navigation, so
   the leave dialog does not ask). Test: `record-drafts.test.ts` "clears every draft but nothing else" (fails on the old code).
3. Open (Q45) — `backend/core/services/records.py:207`: the identifier suggestions use raw SQL (`connection.cursor()`) outside
   `GraphService`, against checklist 5 / AGENTS.md. Parameterized throughout, so no injection; left as is for the human to decide.
4. Note (no change) — `frontend/src/lib/record-merge.ts:15`: a value object is recognized by the keys `uri`/`text`/`ref`/`identifier`.
   A profile with a property whose local name is one of these (e.g. `dcterms:identifier` inside a section) makes the whole section one merge
   unit: coarser conflicts, no data loss. Deriving units from the structure schema would be exact; not needed for KuR.
5. Note (no change) — permissions: every new records endpoint has allowed/denied tests (`READERS`, `WRITERS`, owner-only pin in
   `tests_profiles.py`), private projects answer 404, checks go through `ProjectService.get`/`require`. Optimistic lock compares at
   millisecond precision with `select_for_update`. No `dangerouslySetInnerHTML`, no new ad-hoc `fetch`, no hex colours; UI strings in de + en.

Verdict: **pass** (findings 1–2 fixed in the review session; 3 is open question Q45).

## Human steps
None.
