# WP-159: "Based on" in the ontology builder

Status: draft

Tier: strong   ·   Depends on: WP-137, WP-136, WP-178, WP-129, WP-208   ·   Size: M (one commit series)
<!-- Tier: frontend only with the recommended D1–D3 (existing endpoints). It becomes strong+review if D2 (b) or D3 (b) is chosen
     (backend: imports for `new` ontologies or a reference-model setting). -->

**Rewritten at Prepare 2026-11-22** after Q134 (human 2026-11-18): "Based on" in the ontology builder only, never a forced step;
nothing of it in the form designer, which lists inherited properties behind a closed "More properties"; CRM checks only in the
report. The earlier draft ("make our own based on this" in a class's detail) is replaced.

## Goal
The create and edit form of a class and of a property has an optional field "Based on". It opens a browser of the shipped
reference models (CIDOC CRM and its extensions, D1) to pick a superclass or superproperty; picking one from a model the ontology does
not build on yet adds that model first, after one confirmation. The form designer shows inherited properties behind one closed
"More properties". The CRM checks (WP-144) are no longer shown while editing (badges in lists, hints in details) but in an ontology
report opened from the hint count. ADR-0029 § 3 and § 7 are amended (Human steps).

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 2, 3, 7; `docs/archive/decided-questions.md` § Q134;
`frontend/src/components/resources/edit/ref-input.tsx` (built-on search, WP-119 D2); `frontend/src/hooks/use-reuse.ts`
(`useBuiltOn`, `useAddImport`, `isReusing`); `frontend/src/components/ontology/take-dialog.tsx` (browser pattern);
`frontend/src/components/ontology/check-hint.tsx`; `frontend/src/components/profile-editor/candidate-list.tsx` (`CandidateGroupSection`);
`backend/core/services/ontology_reuse.py` (`add_import`, `_require_reusing`).

## Seams
- `subClassOf` / `subPropertyOf` values written by the field are the same `{uri}` references the existing ref input writes
  (WP-119); `PropertyRules`/`ResourceService` unchanged; `resource-edit.test.tsx`.
- Adding a model goes through `POST /imports` (`useAddImport`): refetches project, resource lists and the checks; the server refuses
  a second version of a model already built on (`reuse.import_exists`), shown with `ProblemAlert`.
- `ref-input.tsx` keeps its search for other reference fields; "Based on" is a field of its own in the registry form for exactly
  `subClassOf` and `subPropertyOf` (no special case in the generic input: the field component is chosen by the registry property).
- Hints: `useOntologyChecks` consumers (`class-browser.tsx`, `property-table.tsx`, `resource-detail.tsx`) lose the badges; the report
  reads the same query; `check-hint.test.tsx`, `property-table.test.tsx`, `resource-detail.test.tsx`.
- Form designer: `candidate-list.tsx` groups (`add-field-dialog.test.tsx` expects "More from CIDOC CRM" today: rewritten, reason Q134).

## Tasks
1. `components/ontology/based-on-field.tsx` + `reference-model-browser.tsx`: list of reference models (D1) with their release,
   search over labels and definitions of classes or properties (`searchBuiltOn` on the release elements), hierarchy optional (D4);
   a pick from a model not built on yet asks "This data model will build on <model> <version>" and calls `useAddImport` first.
2. Registry form: `subClassOf` and `subPropertyOf` render "Based on" (label in the glossary, de + en); own classes and properties
   of the project stay pickable as before.
3. (Dropped 2026-11-24: the CRM checks are removed by WP-208, so there is no ontology report and no badge to move.)
4. Form designer: inherited groups merged into one closed "More properties" (each row names its source in technical details).
5. i18n de + en; glossary row "Based on" in `docs/design/ui-glossary.md`; tier-1 no-technical-text test for the field and browser;
   `docs/STATUS.md` (Ontology editor line: hints only in the report), `CHANGELOG.md`.

## Acceptance criteria
- Editing a KuR class, "Based on" → browser → CIDOC CRM → "Human-Made Object" sets it as superclass; saving needs no other step.
- In an ontology created to build on others that does not build on CRM yet, the browser lists the reference models; picking a CRM
  class asks once, then the ontology builds on CRM and the superclass is set. In a `new` ontology the browser is not offered (D2 (a)).
- No CRM hint appears in the class table, tree, property table or detail panel; the hint count opens the report listing them.
- The form designer shows "More properties" closed; it lists the CRM properties of the class's CRM superclasses.

## Tests required
vitest: field opens the browser, pick sets the reference, pick from a new model confirms and adds the import (mutation called,
refusal shown); field absent where the ontology cannot build on others (D2); report lists hints and opens entries; no badges in
lists; designer "More properties" closed by default and opened by search; tier-1 test (no IRIs/CRM codes in field and browser).

## Out of scope
FrankenOnt side by side (WP-180). CRM properties used directly between own classes (WP-183). Creating subproperties from inherited
properties in one step (the earlier draft; may return as an action in the report). Backend checks (unchanged, WP-144).

## Decisions
Q134 is decided (human 2026-11-18); open here:
- D1 **Decided (human 2026-11-24): we do not define reference models.** The dialog lists every data model with a release that the
  person can read (seeded, imported as a file, released in the app; later brought in from terminology services by adapters as read-only
  projects); those the ontology already builds on first; two copies of the same model both shown with owner and version. Nothing in
  the dialog is specific to CIDOC CRM. Earlier options, kept for the record:
- D1 (earlier) **Which models count as "shipped reference models"?** (a) every public **frozen** ontology project (the seeded CRM family
  are such; no new setting, domain-agnostic); (b) a site setting naming them (`REFERENCE_MODELS`, `settings.py` → +review).
  **Recommendation: (a)**, listed by title with the release the browser would use (latest).
- D2 **Ontologies that cannot build on others** (`origin` not `reused`: `add_import` refuses with `reuse.not_reusing`). (a) "Based
  on" offers only own classes there and the browser only appears in ontologies that build on others; (b) allow `new` ontologies to
  build on releases (backend change, ADR-0020/0025 B3 question → open question Q150). **Recommendation: (a) now**, (b) via Q150.
  **Decided (human 2026-11-24): (a) now;** ADR-0032 lifts the limit in WP-206 (queue line 3), after which the browser shows in
  every editable data model without a change here (the field reads the same `isReusing`).
- D3 **Browser hierarchy.** **Recommendation: a searchable flat list with each element's superclass named** (CRM is broad and flat
  enough; a tree needs the release's hierarchy endpoint that does not exist).
- D4 **"More properties" grouping:** one closed group for all inherited sources. **Recommendation: yes**, rows sorted by label,
  the source named in technical details (domain-agnostic, Q134).
  **Decided (human 2026-11-24): yes, named "More properties".** Filtering or ordering the group by fit is not part of 159 (backlog).
- D5 **ADR amendment text** (human writes or approves): § 3 → "Inheritance is a suggestion, never a copy. The form designer lists a
  class's own properties first; inherited ones behind a closed 'More properties'. The ontology builder has an optional 'Based on'
  field (superclass or superproperty) with a browser of the shipped reference models." § 7 → "… warn, never block, and are shown only
  in the ontology report, not while editing." **Recommendation: approve as written.**

## Human steps
Amend ADR-0029 § 3 and § 7 (D5) when approving.

## Result
