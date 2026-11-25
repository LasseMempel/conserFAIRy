# WP-159: "Based on" in the ontology builder

Status: done   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: strong+review   ·   Depends on: WP-137, WP-136, WP-178, WP-129, WP-208   ·   Size: M (one commit series)
<!-- +review: the release classes endpoint (`backend/core/api/releases.py`) gains the classes' parents. -->

**Rewritten at Prepare 2026-11-24** (Q134, ADR-0032, human 2026-11-24): "Based on" in the ontology builder, never a forced step; no
defined reference models; a tree per data model; the CRM checks are gone (WP-208); the form designer's "More properties" is WP-209.

## Goal
The create and edit form of a class and of a property has an optional field "Based on" (a list: one class may be grounded in several
data models). It opens a dialog: choose a data model (every readable one with a release, D1), browse its classes as a tree or search
all models at once, pick a parent; picking from a model the ontology does not build on yet adds that model first, after one
confirmation.

## Read first
`docs/adr/0032-own-and-foreign-by-namespace.md` § 3, § 5; `frontend/src/components/resources/edit/ref-input.tsx` (built-on search,
WP-119 D2); `frontend/src/hooks/use-reuse.ts` (`useBuiltOn`, `useAddImport`, `isReusing`); `frontend/src/components/ontology/take-dialog.tsx`
(dialog pattern); `frontend/src/components/resources/resource-tree.tsx`; `backend/core/api/releases.py` (`release_classes`);
`backend/core/schemas/releases.py` (`ReleaseClassOut`); `backend/core/services/property_candidates.py` (`classes`).

## Seams
- `subClassOf` / `subPropertyOf` values written by the field are the same `{uri}` / `{ref}` references the ref input writes (WP-119);
  `PropertyRules`/`ResourceService` unchanged; `resource-edit.test.tsx`.
- `ReleaseClassOut` gains `parents` (URIs, D3); its other reader, the create-project dialog (what a form documents, WP-112), ignores
  them: `create-project-dialog.test.tsx`; `make api-check`. Properties need the same for superproperties (a release properties list
  with `parents`, or the existing candidates call: D4).
- Adding a model goes through `POST /imports` (`useAddImport`): refetches project and resource lists; the server refuses a second
  version of a model already built on (`reuse.import_exists`), shown with `ProblemAlert`. Until WP-206, ontologies not created to
  build on others offer only their own classes and properties (D2).
- `ref-input.tsx` keeps its search for other reference fields; "Based on" is chosen by the registry property (`subClassOf`,
  `subPropertyOf`), no special case in the generic input.
- The tree is the existing one, never a copy (human 2026-11-24): the release's classes go through `buildTree` (`lib/tree.ts`) and
  render in `ResourceTree` read-only (no `onMove`, so no drag); its search (`filterTree`/`searchTree`) and expand state are reused;
  a class with several parents in its model appears under each (as today). `resource-tree.test.tsx` stays green.

## Tasks
1. Backend: `PropertyCandidates.classes` and `ReleaseClassOut` carry `parents` (own-release parents and outside ones, as URIs);
   tests incl. the endpoint permission test (reader allowed, non-member of a private project denied).
2. `components/ontology/based-on-field.tsx`: the chosen parents as chips with their model's name; "+ Based on …" opens the dialog.
3. `components/ontology/based-on-dialog.tsx` (+ small parts): model dropdown (built-on models first and preselected, then the other
   readable ones; two copies of one model both shown with owner and version); the chosen model's tree: only its own classes, a class
   whose parent lies in another model is a top-level entry with a note "a kind of <parent> (<model>)"; search over all listed models
   by label and definition, hits named with their model, choosing a hit opens it in its model's tree; "Pick" adds it (D1, D3).
4. A pick from a model not built on yet: confirmation "This data model will also build on <model> <version>", then `useAddImport`,
   then the reference.
5. Registry form: `subClassOf` and `subPropertyOf` render "Based on" (label in the glossary, de + en).
6. i18n de + en; glossary row "Based on" in `docs/design/ui-glossary.md`; tier-1 no-technical-text test for field and dialog;
   ADR-0029 § 3 amended (D5); `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- Editing a KuR class, "Based on" → dialog opens on CIDOC CRM's tree → E77 → E70 → … → "Human-Made Object" → Pick sets it as parent.
- Choosing CRMsci shows its own classes together; "Sampling" is a top-level entry noting "a kind of … (CIDOC CRM)".
- Searching "sample" lists hits of CRM and CRMsci with their model; choosing one shows it in its model's tree.
- A second parent from another readable model is added after one confirmation; the field shows both with their models.
- In an ontology not created to build on others, the dialog lists only its own classes (until WP-206).

## Tests required
pytest: `parents` in the release classes response; permission test (allowed, denied). vitest: field and chips; dialog model choice
and order; tree roots and outside-parent note; cross-model search; pick, and pick from a new model (confirm, mutation, refusal shown);
tier-1 test (no IRIs or CRM codes outside technical details).

## Out of scope
"More properties" in the form designer (WP-209). FrankenOnt side by side (WP-180). CRM properties used directly between own classes
(WP-183). Generic ontology checks (backlog). Terminology-service adapters (they only add more models to the list later).

## Review focus
The new `parents` field leaks nothing of releases the caller cannot read; the dialog lists only readable models.

## Decisions
- D1 **Decided (human 2026-11-24): we do not define reference models.** Every data model with a release the person can read
  (seeded, imported as a file, released in the app; later from terminology services through adapters, as read-only projects); those
  the ontology builds on first; nothing specific to CIDOC CRM.
- D2 **Decided (human 2026-11-24): until WP-206, own classes only** in ontologies not created to build on others; ADR-0032 then
  lifts it without a change here.
- D3 **Decided (human 2026-11-24): a tree per data model** with search across all models. Each model's tree holds only its own
  classes, so an extension (e.g. CRMsci) stays together; a class whose parent is in another model is a top-level entry with a note
  naming that parent and model (human: "extensions exist for a reason and treat a whole specific domain").
- D4 **Superproperties in the dialog:** properties get the same dialog (tree of superproperties per model). **Recommendation:** yes,
  through a release properties list with `parents` next to the classes one (same endpoint module, same review).
  **Decided (human 2026-11-24): same dialog.**
- D5 **ADR-0029 amendment** (human approves; § 2 and § 7 are written by WP-208 with the text there, § 3 here): § 3 → "Inheritance is a suggestion, never a copy. The form designer lists a class's own properties first,
  inherited ones behind a closed 'More properties' (WP-209). The ontology builder has an optional 'Based on' field (superclass or
  superproperty) that picks from any readable data model." **Approved (human 2026-11-24).**

## Human steps
None (ADR-0029 is amended by the agent once D5 is approved).

## Result
2026-11-24. Backend: `PropertyCandidates.classes()`/`properties()` (`_entries`) carry `parents`, read from the release's own snapshot
only (own `{ref}` under its namespace, `{uri}` as stored), so nothing of other releases is revealed; new
`GET …/releases/{version}/properties` (`ReleasePropertyOut`); `tests_release_entries.py` (parents in and outside the release,
deprecated left out, reader allowed, stranger/anonymous 404 on a private model). Frontend: `BasedOnField` (chips + model name),
`BasedOnDialog` + `based-on-parts.tsx`, `useBasedOnModels`/`useBasedOnPick` (`hooks/use-based-on.ts`), `useBasedOnDialog`,
`lib/based-on.ts` (release tree via `buildTree`, cross-model search, outside-parent note); `ResourceTree` gained `note` and `reveal`
(no copy, no `onMove`). A pick from another model takes the entry in (as the reference input does, WP-119) and stores `{ref}`;
from a model not built on yet, after one confirmation, `POST /imports` first. Field labels `subClassOf`/`subPropertyOf` are now
"Based on" in detail view and form. ADR-0029 § 3 amended (D5); glossary row added.
Tests rewritten: `builds-on.test.tsx` "an own subclass of a CRM class not taken yet" now picks the parent through the dialog (the
reference-input search it used is replaced for `subClassOf`); `resource-edit.test.tsx` and `value-type-choice.test.tsx` only renamed
the group "Subclass of" → "Based on".
Open: Q163 (no owner in `ProjectOut`, so copies are told apart by title, version and organisation only).

## Review
2026-11-25, Claude Opus 5.5 (batch review "Graph overhaul", with WP-208). Diff `fa90651`, `f6d944d`, `0ea7d1e`.
- Review focus: `parents` is read from the requested release's own snapshot only (`_own_refs`, `ReleaseService.uri_in`); no chain is
  built for `classes()`/`properties()`, so nothing of other releases is revealed. The dialog lists only models `GET /projects` returns
  (readable) and their `listReleases` (readable; `Release.Meta.ordering = created_at`, so `.at(-1)` is the newest).
- Permissions: `GET …/releases/{version}/properties` has allowed/denied tests (`tests_release_entries.py::test_readers_only`) and is
  swept by `tests_permissions_sweep.py` from the live schema.
- Seams looked at: `PropertyCandidates` callers (`api/releases.py`, `profiles.py`, `record_names.py`: `classes()` keeps the old
  `is_class` filter); `ReleaseClassOut` reader `create-project-dialog` (ignores `parents`); `FieldInput` (based-on branch only with
  `context.ontology`, so profile/record forms keep the reference input); `ResourceDetail` callers pass the class tree (class browser)
  or the property tree (property browser), so `taken` matches the kind being edited; `ResourceTree` (`note`, `reveal` optional,
  `resource-tree.test.tsx` green). Writes: the pick runs `POST /imports` and the take before the form is saved, as the reference input
  does (WP-119); both invalidate project and resources, the release entries are immutable (`staleTime: Infinity` holds).
- Check 13: `FieldInput` now has name-based branches for `inverseOf` and `subClassOf`/`subPropertyOf` (a table, `BASED_ON_KINDS`);
  two, not a finding.
- `_own_refs` resembles `ReleaseChain.uri`/`refs`, but resolves only under the own namespace without building the chain (that is the
  point of the review focus); not a duplicate to merge.
- Q163 (owner name) decided and queued as WP-211.
No findings. Verdict: **pass**.
