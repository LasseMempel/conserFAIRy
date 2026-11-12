# WP-022: Profile editor (form designer)

Status: done

Tier: strong   ·   Depends on: WP-017, WP-018, WP-020, WP-069   ·   Size: L

## Goal
Profile projects get a **Form** tab that looks like the record form it produces: sections with field cards. Editors click a card and
change it in plain language (required/conditional/recommended/optional, more than once, label and help text de + en, input type,
allowed values with labels, which vocabulary and branch), hide or move fields, manage groups and save. Semantic details (CRM path,
classes, IRIs) are only in a closed "Technical details" panel. Owners **publish a version** (release) from the releases tab (any project
kind) so the edited profile can be pinned; anyone who can see a profile **makes their own copy** (derive).

## UX principle
The person adapting a profile is a domain expert, not a semantics specialist: no IRIs, CURIEs, CRM, SHACL or "path" in the default view;
words from the form (field, section, required, list of values, vocabulary). Technical details on demand only.

## Read first
`docs/domain-model.md` § Profiles and records (field config, after WP-069); `docs/adr/0010-profile-shacl-validation.md`;
`docs/adr/0019-profile-projects-and-shacl-exchange.md`; `docs/adr/0008-vocabulary-sources-and-bindings.md`;
`backend/core/schemas/profiles.py` (`ProfileField`, `ProfileContent`, `DEFAULT_WIDGET`); `backend/core/services/profiles.py` (`update`, `derive`);
`backend/core/services/profile_tree.py`; `backend/core/api/profiles.py`, `api/releases.py`; `frontend/src/components/project/project-tabs.ts`,
`release-list.tsx`; `frontend/src/components/record-form/` (section navigation, group navigation — reuse, do not copy);
`frontend/src/components/vocabulary-picker/` (props); `frontend/src/hooks/use-unsaved-changes-guard.ts`.

## Tasks
1. Backend: optimistic lock on `PUT …/profile` (E2): `ProfileUpdate.revision` (project revision from `GET`), mismatch → 409 with
   `current`; `ProfileOut.revision`. Widget/value-kind compatibility enforced in `ProfileField` (422) from one table next to
   `DEFAULT_WIDGET`, served as `ProfileOut.widgets` (value kind → allowed widgets, E5). Option labels (WP-069 `{value, label}`) editable.
2. Frontend `components/profile-editor/`: section navigation and groups as in the record form (shared component, refactored if needed);
   per section a list of **field cards** (label, input-type icon, obligation badge, "more than once", vocabulary name). Section cards
   open their fields in place (drill-down as in the form).
3. Settings panel for the selected field, plain language: obligation (four levels with a one-line explanation each), "can be entered
   more than once", label and help text (de + en tabs), input type from the compatible list (Text, Long text, Number, Date, Yes/No,
   Choice, Term from vocabulary, Reference), allowed values (label de + en per option; order), for vocabulary terms "Terms from
   [vocabulary] starting at [branch]" (scheme from the sources the user can use, branch via `VocabularyPicker` browse), "only the most
   specific terms" (`select: leaf`), "allow other web addresses" (`allow_manual`). Closed "Technical details" panel: path (property
   labels, IRIs on hover), classes, nesting.
4. Card actions: move up/down within its section (E4), hide (= remove; confirm; a section takes its fields with it). Groups: add,
   rename de + en, reorder, delete only when unused.
5. Working copy in component state, explicit **Save** (E3), leave guard via `use-unsaved-changes-guard`, 409 → dialog "changed by
   someone else: reload (your changes are lost) / keep editing" (no merge, E2). 422 errors shown on the card and the field.
6. Releases tab: "Publish version" for editors and owners as the existing release permission allows (all kinds, not frozen; version input, `POST …/releases`, errors via `ProblemAlert`). Profile overview:
   "Make my own copy" (logged-in users; version select, new name/slug; opens the new project). Frozen profiles and readers see the
   designer read-only with a hint to make a copy.
7. `hooks/use-profile.ts` (TanStack Query over the generated client), i18n de + en, `docs/STATUS.md`.

## Acceptance criteria
- On a copied KuR profile, an editor sets a field from optional to required, saves, publishes version `0.4`, pins it in a documentation
  project, and the record form shows the field as required.
- The default view of the designer shows no IRI, CURIE or CRM term (test: no `http`/`crm:` text outside the technical panel).
- Two editors saving the same base revision: the second gets 409 and the dialog; nothing is overwritten.
- Viewers and frozen profiles see no edit controls; contributors cannot save (403, controls hidden).
- A date field cannot become "Term from vocabulary" (UI offers only compatible types; API 422).
- Profile export → import round trip unchanged after an edit that only reorders.

## Tests required
Backend: `PUT …/profile` lock (200, 409 with `current`), widget compatibility (422), permission tests allowed (editor) / denied (contributor,
viewer, anonymous); `POST …/releases` allowed (owner) / denied (editor) if not covered yet. Frontend vitest: designer renders the KuR
fixture, edit + save sends the revision, 409 dialog, read-only mode, no IRIs in the default view, publish and copy dialogs.

## Out of scope
Adding new fields / a path builder from the ontology (E1, own package after the MVP), conditional visibility rules, per-project binding
overrides (WP-064), ontology extension (WP-053), changing the root class or the ontology release, a graph view.

## Decisions (human, 2026-11-10)
- **UI:** form designer (editor looks like the record form, plain-language settings, technical details on demand), not a table or graph.
- **E1** No adding of fields in this package. **E2** Optimistic lock, 409 + reload, no merge. **E3** Explicit save of the whole working copy.
  **E4** Up/down buttons, no new dependency. **E5** Compatibility table in the backend, served to the client. **E6** No separate
  preview: the designer is the preview. **E7** Publish version and make a copy are part of this package.

## Human steps
None.
