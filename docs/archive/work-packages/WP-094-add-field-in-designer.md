# WP-094: Adding fields in the form designer

Status: done

Tier: strong+review   ·   Depends on: WP-022   ·   Size: M (one commit series)

## Goal
"Add field" inside a section of the form designer lists the properties of the form's data model release that fit the section's
class (plain labels, definitions, search; properties of more general classes on request). A value property adds a field; a relation
to another class adds a nested part whose own fields are added the same way (Q55 option A).

## Read first
`docs/archive/decided-questions.md` Q55; `docs/domain-model.md` § Profiles and records (field config); `backend/core/schemas/profiles.py`
(`ProfileField`, `PathStep`, `WIDGETS_BY_KIND`); `backend/core/services/profile_tree.py` (`ProfileTree`);
`backend/core/services/releases.py` (`ReleaseService.snapshot`, `resources_by_uri`); `frontend/src/lib/profile-draft.ts`;
`frontend/src/components/profile-editor/profile-designer.tsx`, `field-card.tsx`.

## Seams
- `ProfileService.update` validates the saved fields (`ProfileContent`) → a new field must pass it unchanged; test: add, save, reload.
- Record schema (`ProfileSchemaBuilder`) and SHACL export read the fields → round-trip test of a profile with an added nested part.
- Record keys come from `ProfileTree` (qualified steps when two siblings share a property) → adding a second field on the same
  property with another class must get distinct keys; test.
- Designer copy + revision (ADR-0024): adding is a draft change like rename; save/409 path unchanged.
- Data model upgrade (WP-099, `UpgradeCheck`) compares by URI → fields added here are ordinary fields; no change.

## Tasks
1. `GET /api/projects/{slug}/profile/properties?class=<iri>&inherited=<bool>` (readers of the profile, D1): from the profile's
   ontology release snapshot, the properties whose `domain` is the class (or, with `inherited`, one of its superclasses inside the
   release), with label, definition, kind (object/datatype), range and a suggested value kind (D2). Logic in a service class.
2. `ProfileDraft.addField(sectionPath, property, choice)`: builds the `path` (parent steps + new step with `class` for relations),
   `value_kind`, default `widget`, `nesting: "inline"` + `target_class` for nested parts, order at the end of the section.
3. "Add field" button per section (and per nested part) → dialog with search, plain labels, definition, "show properties of more
   general kinds" toggle; already used properties marked.
4. i18n de + en (tier 1: no IRIs or CRM codes, glossary words); `make api`; `docs/STATUS.md`.

## Acceptance criteria
- In the KuR form, "Add field" in the object section lists properties with domain = its class first; the toggle adds inherited ones (test).
- Adding a value property and saving → the record form of a new form version shows the field (backend round trip test).
- Adding a relation → nested part with its own "Add field" (test).
- Dialog shows no IRIs/CURIEs/CRM codes (tier-1 test).
- Endpoint: reader of a public profile allowed, stranger on a private one 404 (permission tests); unknown class → empty list.

## Tests required
Backend: candidate service (domain, inherited, no domain, range → value kind), endpoint permissions; frontend: draft unit tests,
dialog, nested part, no-technical-text test.

## Out of scope
Starting a new form (WP-112); properties without domain beyond D3; suggested mandatory fields; copying fields from other forms (Q55).

## Review focus
Class parameter validated as an IRI; snapshot read only for a release the user can read; no label text rendered as HTML.

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 Candidates computed on the server from the release snapshot (one endpoint), not in the browser from the whole snapshot.
  Decided: server (snapshot of CIDOC CRM-sized models is large; superclass walk stays in Python).
- D2 Value kind of a new field: datatype property by range (`xsd:string` → text, `decimal`/`integer` → number, `date`/`gYear` →
  date, `anyURI` → web address, otherwise text); object property → the dialog asks "a nested part (its own fields)" or "a term from
  a vocabulary" (then the existing binding editor). Decided: yes, offer both for relations (KuR is full of vocabulary fields;
  Q55 only named the nested part).
- D3 Properties without a domain (allowed, Q28): listed only under "show properties of more general kinds". Decided: yes.

## Human steps
None.

## Review
2026-11-13, Claude Opus 5.5 (batch review Editing 1: WP-111, WP-040, WP-094, WP-112; `reviewed..HEAD`, `make tested` covers HEAD).
- Candidates computed on the server from the snapshot of the profile's release (D1); the snapshot is read only when the caller can view
  the data model (`profiles.py:property_candidates`, test); `class` validated as http(s) IRI; unknown class → empty list (test).
- `ProfileDraft.addField`: distinct paths for section (`class` step) and term/value; existing path → no change; second field on the same
  property with another class gets its own record key (backend test via `ProfileSchemaBuilder`); save/reload/release/SHACL round trip
  tested. Labels rendered as text; tier-1 test present. `DEFAULT_WIDGET` mirrors the backend map (a drift is refused by `profile.widget`).
- Seams looked at: `ProfileService.update`/`ProfileContent`, `ProfileSchemaBuilder`, SHACL writer/reimport, `ReleaseService.resources_by_uri`.
  Check 12 not triggered (no change to `ProfileTree`, schema builder, validator, writers).
Verdict: **pass**.
