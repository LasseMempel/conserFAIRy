# WP-159: "Make our own based on this"

Status: draft

**Rewrite at Prepare (human 2026-11-18, Q134):** "Based on" in the ontology builder only (roadmap row 159); nothing of
this in the form designer. The text below is the earlier draft.

Tier: strong +review   ·   Depends on: WP-137, WP-136, WP-178   ·   Size: M (one commit series, to be checked at Prepare)

## Goal
An ontology that builds on CIDOC CRM gets its own application properties from CRM ones in one step: "make our own based on this"
on an inherited CRM property creates a property in the ontology (own label, definition, "applies to" = the class, value class
preset from the CRM range) that is a subproperty of the CRM one (ADR-0029 § 3). Forms then use it after the next data model release.

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 3; `docs/work-packages/WP-137-property-candidates-across-built-on-releases.md`
§ Tasks 2–4; to be completed at Prepare (after D1).

## Seams
To be written at Prepare (after D1): property create path (`PropertyRules`, `ResourceService`), ontology views, designer hint of WP-136.

## Tasks
To be written at Prepare (after D1).

## Acceptance criteria
To be written at Prepare.

## Tests required
To be written at Prepare; the new property gets a permission test (editor allowed, reader denied).

## Out of scope
Copying CRM properties into the ontology (ADR-0029 § 3: inheritance is a suggestion, never a copy).

## Decisions
- D1 (human, 2026-11-16): **Where does the action live?** The human prefers the **ontology view** over the form designer, since the
  property is written into the ontology project, and the form can only use it after a new data model release and an upgrade.
  **Recommendation: ontology view.** A class's detail (list/tree and graph, WP-129) gets a part "More from CIDOC CRM": the properties
  the class inherits through its CRM superclasses (read with WP-137's `ReleaseChain`); each has "make our own based on this", which
  opens the normal "New property" form (WP-124) prefilled: label from the CRM label, "applies to" = this class, value type from the
  CRM range, "based on" = the CRM property (`subPropertyOf`). The form designer keeps only WP-136's hint, with a link "open the data
  model" to that class (navigation, no write from the designer). Then WP-130 carries the new release to the form.
  This amends the wording of ADR-0029 § 3 ("the form designer lists … 'make our own based on this' creates …"): the ADR row needs a
  one-line amendment by the human when D1 is decided. Dependencies would become WP-137, WP-129 (instead of WP-136), WP-130.
- D2: Value class of the new property: the CRM range as it is, or "choose an own subclass" in the same step. **Recommendation: the CRM
  range preset, changeable in the form** (one step, no new class created implicitly).

## Human steps
Decide D1 (and amend ADR-0029 § 3 if the ontology view is chosen).

## Result

## Review
