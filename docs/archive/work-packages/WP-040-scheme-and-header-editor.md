# WP-040: "About this vocabulary" and the data model header become editable

Status: done

Tier: strong+review   ·   Depends on: WP-027, WP-114   ·   Size: M (one commit series)

## Goal
Owners edit the concept scheme of a vocabulary (title, description, license, creators, keywords …) and the header of a data model
(`owl:Ontology`) with the same registry-driven form as WP-114. The data model header gets the read and write endpoints the scheme
already has (ADR-0011).

## Read first
`docs/adr/0011-project-metadata-and-derived-properties.md` § Decision; `backend/core/services/schemes.py` (`ConceptSchemeService`);
`backend/core/api/schemes.py`; `backend/core/schemas/owl.py` (`OntologyHeader`); `backend/core/permissions.py` (`can_manage`);
`frontend/src/components/vocabulary/scheme-panel.tsx`; `lib/resource-form.ts` and `components/resources/edit/` (WP-114).

## Seams
- Title, description, license are `Project` columns also written by `PATCH /projects/{slug}` and shown in the project header, list
  and shapes ETag → invalidate the project query after a save; test: header shows the new title.
- `Project.revision` is bumped by the scheme write → tree ETags and cached SHACL reports follow; no change needed, one test.
- `ProfileHeader(OntologyHeader)` (profiles) inherits the model → header endpoint must refuse profile projects (kind check), test.
- Concurrent edit: the scheme PUT has no base version → D2.
- Frozen projects refuse writes (`project.frozen`) → read-only view, test.

## Tasks
1. Generalise `ConceptSchemeService` into one header service for both kinds (model by kind: `ConceptScheme` / `OntologyHeader`;
   same column mapping), no copy (AGENTS.md "extend, don't copy").
2. `GET`/`PUT /api/projects/{slug}/header` for ontology projects (owner, `can_manage`), coded errors; scheme endpoints unchanged.
3. PUT of both carries `revision` (D2): stale → 409 `header.stale` with `current`.
4. Frontend: `SchemePanel` gets "Edit" (owner, not frozen) with the WP-114 form for `skos:ConceptScheme`; ontology projects get an
   "About this data model" tab (`project-tabs.ts`) with the same panel for `owl:Ontology`.
5. `make api`; i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Owner edits scheme title and license → project header and list show them (tests); editor and viewer get no edit button and the
  API answers 403/404 (permission tests allowed/denied for both endpoints).
- `GET …/header` on a vocabulary or profile project → 404 with code.
- Stale revision → 409 and the conflict dialog.
- Frozen project: read-only.

## Tests required
Backend: both endpoints allowed/denied, kind refusal, frozen, stale; frontend: edit, conflict, read-only.

## Out of scope
RDF export of the header (WP-036); editing namespace/URI (project settings); a general project settings dialog.

## Review focus
Header service validates through the Pydantic model only (ADR-0018); `metadata` keeps no unknown keys; kind check on every route.

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 Who edits: owners only (`can_manage`, as the scheme PUT today). Decided: yes; editors edit entries, owners the description of the whole.
- D2 Base version: `Project.revision` sent with the PUT (like the form designer). Decided: yes.

## Human steps
None.

## Review
2026-11-13, Claude Opus 5.5 (batch review Editing 1: WP-111, WP-040, WP-094, WP-112; `reviewed..HEAD`, `make tested` covers HEAD).
- `ProjectHeaderService` replaces `ConceptSchemeService` (no copy); kind checked on every route before the role (profile projects 404,
  test); validation through the Pydantic model only; `metadata` keeps no unknown keys (test); frozen read-only; stale → 409 with `current`.
- Frontend: `RegistryForm` keeps a dirty copy on its old base, so a stale save meets the conflict dialog; project queries invalidated.
- Seams looked at: importers (`base.py`, `edition.py` → `project_fields`), `ProjectService.update` (PATCH), `use-resources.ts`
  invalidation, `ResourceFields`.
- **Finding (open → Q91):** `PATCH /projects/{slug}` (`services/projects.py:75`) changes title, description and license without moving
  `Project.revision`, so the header lock (D2) does not see it: a header form opened before such a PATCH saves over it. No UI writes PATCH
  today (latent). Not fixed here: bumping the revision on PATCH also makes open form-designer copies of profile projects stale (a
  decision). Q91 also notes the other side of D2: any concept write moves the revision, so an open header form meets the conflict dialog.
- Q90 named WP-040 for plain group titles in `ResourceFields`; WP-040 did not include it (not in its tasks) and the header panel shows the
  same raw group names (`dcterms`). Q90 re-pointed to a follow-up.
Verdict: **pass** (Q91 open).
