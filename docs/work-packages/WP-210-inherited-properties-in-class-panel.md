# WP-210: Inherited properties in a class's detail panel

Status: draft

Tier: strong+review   ·   Depends on: WP-129   ·   Size: S (one commit series; split from WP-129, human 2026-11-24)

**Split (WP-129 implementation, 2026-11-24):** WP-129 asked for this section "from the list the form designer already loads (no
backend change)". That list (`GET /api/projects/{slug}/profile/properties`, `ProfileService.property_candidates`) only works for a
form project: it reads the form's data model **release**. A data model's working copy has no release, so its own classes and
their parents are not in any chain the endpoint can read. Human 2026-11-24: split it off as its own package with an endpoint change.

## Goal
The detail panel of a class in the ontology editor lists, read-only, the properties it inherits from its parents (own and built-on,
e.g. the CRM properties of "Objekt" through Human-Made Object), each with its label and the data model it comes from.

## Read first
`backend/core/services/property_candidates.py` (`PropertyCandidates.for_class`, `superclasses`); `backend/core/services/release_chain.py`
(`ReleaseChain.__init__`, `_walk`); `backend/core/api/profiles.py` (`profile_properties`); `backend/core/services/profiles.py`
(`ProfileService.property_candidates`); `frontend/src/hooks/use-profile.ts` (`useFieldCandidates`); `frontend/src/lib/candidate-groups.ts`;
`frontend/src/components/resources/resource-body.tsx`.

## Seams
- `PropertyCandidates` is read by the form designer (WP-094, WP-136, WP-209) and `RecordNames`: their tests stay green
  (`core/tests_property_candidates*.py`, `add-field-dialog.test.tsx`).
- `ReleaseChain` starts from a `Release`; the working copy needs a start that is not a release (D1). Permission: only readers of
  the data model, built-on releases the caller cannot read skipped (as `_walk`).
- Detail panel: `resource-detail.test.tsx`; tier-1 (no IRIs/CURIEs/CRM codes in the section).

## Tasks
1. Backend: the candidates of a class of a data model's working copy (D1), `inherited=true`, only the inherited ones (D2).
2. Permission test (reader allowed, non-member of a private data model 404) and `make api-check` (`openapi/app.json`).
3. Frontend: a hook next to `useFieldCandidates` (generated client), a read-only "Inherited properties" section in the class panel
   (label without code, the model it comes from), collapsed when long (D3).
4. i18n de + en; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- The detail panel of "Objekt" (KuR) lists the CRM properties it inherits, read-only, with "CIDOC CRM" as their source.
- A class without parents shows no section; a viewer sees the same list; a non-member of a private data model gets 404.

## Tests required
pytest: candidates of a working-copy class through an own and a built-on parent; permission allowed/denied. vitest: the section
lists inherited properties with their source; no technical text.

## Out of scope
Changing which properties the form designer offers. Editing inherited properties.

## Decisions
- D1 **Where the list comes from.** (a) extend `GET …/profile/properties` to accept a data model project (its working copy plus the
  releases it builds on); (b) a new `GET …/classes/{local_id}/inherited-properties` on the ontology side. **Recommendation: (b)**:
  the profile endpoint keeps one meaning (a form's release), the new one reads the working copy; both go through `PropertyCandidates`
  with a chain that can start from the working copy (extend `ReleaseChain`, do not copy it).
- D2 **Which properties.** Only the inherited ones (the class's own are already in the property table). **Recommendation: yes.**
- D3 **Long lists** (a CRM class inherits dozens). **Recommendation:** grouped by source model, collapsed beyond ten, like the
  form designer's "More properties" (WP-209).

## Human steps

## Result
