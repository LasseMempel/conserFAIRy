# Audit 2026-11 · Task 5: duplication and bloat (bounded)

`pyoxigraph` is unused: its only mention is `backend/pyproject.toml:17` (and `uv.lock`); no import anywhere. Remove it until the
read model of ADR-0001 is built.

## Refactor candidates (ranked, at most five)
| # | Candidate | Evidence | Lines saved | Risk | Worth a package? |
|---|---|---|---|---|---|
| 1 | Pure value helpers shared by validator and RDF writer (ISO date check, JSON pointer, XSD constants) | `ISO_DATE` + `fromisoformat` in `services/record_validation.py:21,92` and `services/exporters/records.py:21,191`; pointer escaping in 3 backend places; `XSD` defined in 3 modules | ~25 | low | Yes, inside the fix for AUDIT-1/2/12: the point is that both reports cannot drift |
| 2 | One form-and-version chooser, one title-and-short-name field group (frontend) | `components/records/pin-profile.tsx` (87) and `components/projects/form-version-field.tsx` (55) run the same two queries; `make-copy-dialog.tsx` re-implements the slug field of `create-project-dialog.tsx` worse (W-5) | ~75 | low | Yes, with the copy-dialog package |
| 3 | One access helper for routers | 14 × "get project, require permission" in 7 routers; three private `_project`/`_service` helpers | ~35 | medium (every router, review tier) | Yes, small; also the place for the project-kind check of AUDIT-7 |
| 4 | Shared test fixtures | 8 `from core.tests_* import …  # noqa` lines across 14 fixture-using modules; 17 frontend tests repeat the `vi.mock("@/api/app/sdk.gen")` list | ~60 | low | Yes, cheap |
| 5 | `ReleaseService.by_ref({project, version})` | 4 lookups with 3 different "missing" behaviours (`services/profiles.py:84`, `record_export.py:50`, `exporters/records.py:54`, `exporters/shacl.py:46`) | ~10 | low | Only together with #1 |

Not worth it: `staleCurrent`/`staleProfile` (12 lines), the thin importer subclasses, `_lang_map` vs `RdfMapper._assign`.
Defined but unused today (planned packages, keep): `Project.binding_overrides` and the `bindings` parameter of `RecordValidator.check`
(WP-064), `Project.Status.STAGING` (WP-030).

## Frontend bundle (the build warning)
One chunk of 990 kB (about 300 kB gzipped), no `lazy(` or dynamic `import(` in `src/`. Share of rendered code: react-dom 22 %,
Radix 10 %, react-router 10 %, ajv 10 % (+ fast-uri 1 %), react-day-picker + date-fns 7 %, i18next 4 %, both locale files 2 %.
About a fifth (ajv, date picker, record form) is needed only when a record is open, the designer and import dialogs only on their pages.
Proposal (cheap, S): `React.lazy` per route in `App.tsx` for the record, form-designer and setup pages; load the inactive locale on
demand; a size budget for the entry chunk in `frontend/scripts/test.sh` so the warning becomes a failing check.
