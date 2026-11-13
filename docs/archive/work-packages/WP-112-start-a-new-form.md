# WP-112: Start a new form

Status: done

Tier: strong+review   ·   Depends on: WP-022, WP-094   ·   Size: M (one commit series)

## Goal
"Define a form" in the create dialog asks for the data model (a release of an ontology project), what is documented (its root
class, in plain words), title and license, then opens the empty form designer, where WP-094's "Add field" fills it. A profile
project without a `Profile` row (created before this package, or an interrupted creation) shows the same choice in the designer.

## Read first
`docs/domain-model.md` § Profiles and records (`Profile`); `backend/core/services/profiles.py` (`ProfileService.create`);
`backend/core/api/profiles.py`; `frontend/src/components/projects/create-project-dialog.tsx`, `form-version-field.tsx` (pattern of
an extra step); `frontend/src/components/profile-editor/profile-designer.tsx`; `frontend/src/lib/licenses.ts`; `docs/design/ui-glossary.md` rows 18–25.

## Seams
- `GET …/profile` answers 404 for a profile project without a row → the designer shows the chooser instead of an error; test.
- Documentation projects pin profile releases → an empty form can be published (release) but is useless; D3.
- Project list / overview read `Profile` for the "based on" line → empty profile (no fields) renders; test.
- `ProfileService.derive` and the SHACL import also call `create` → unchanged; their tests stay green.

## Tasks
1. `POST /api/projects/{slug}/profile` (`can_edit`, profile project without a row; 409 `profile.exists` otherwise): body
   `{ontology: slug, version, root_class}`; release must be readable by the user and `root_class` a class in that release
   (`profile.root_class_unknown`). Calls `ProfileService.create` with empty fields and groups.
2. `GET /api/projects/{slug}/releases/{version}/classes` or reuse of the WP-094 service (D1): classes of a release with label and
   definition for the chooser.
3. Frontend: `FormBaseField` (data model chooser: readable ontology projects with a release, latest preselected; "what do you
   document?" list with search and definitions) used by the create dialog for kind `profile` and by the designer's empty state.
   License chooser (D2). After creation: navigate to `/p/<slug>/form`.
4. i18n de + en (tier 1); `make api`; `docs/STATUS.md`.

## Acceptance criteria
- Create "Define a form" with the KuR data model release and "object" → designer opens, empty, "Add field" available (test).
- POST twice → 409; on a vocabulary project → 404/422 with code; root class not in the release → 422 (backend tests).
- Viewer cannot POST (permission test allowed/denied); a private ontology of another user is not offered and refused.
- Chooser shows no IRIs/CURIEs (tier-1 test).

## Tests required
Backend: endpoint allowed/denied, the refusals; frontend: create flow, designer empty state, no-technical-text test.

## Out of scope
Starting from a template or copying fields (Q55); changing the data model of an existing form (WP-099 exists); organisation forms.

## Review focus
Readability check of the chosen release (no access to private ontology releases through the class list or the POST).

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 Class list: one endpoint for "classes of a readable release" (release-level, used by WP-112, and by WP-094 for nested parts if
  useful). Decided: yes, under the release route.
- D2 License: chooser with CC BY 4.0 (default), CC BY-SA 4.0, CC0 1.0 and "other web address". Decided: yes, CC BY 4.0 default.
- D3 Publishing an empty form: the "Publish version" dialog refuses (`profile.empty`) while the form has no field. Decided: yes.

## Human steps
None.

## Review
2026-11-13, Claude Opus 5.5 (batch review Editing 1: WP-111, WP-040, WP-094, WP-112; `reviewed..HEAD`, `make tested` covers HEAD).
- `POST …/profile`: `can_edit` on the form project; the data model is looked up through `ProjectService.get` (private ontologies of
  others → 404, test), must be an ontology release and contain the class; project row locked against a double start (409
  `profile.exists`). `GET …/releases/{version}/classes` checks read access of the release's project (test).
- `profile.missing` vs `profile.not_profile` split: both 404; only the designer reads the new code (`profile-designer.tsx`).
- D3: `ReleaseService.create` refuses `profile.empty` (also for a profile project without a row); translated de + en.
- Create flow: the start call's error is not thrown (as the B5 pin), the designer's empty state asks again (test).
Verdict: **pass**.
