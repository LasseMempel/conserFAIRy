# ADR-0003: Ontology → Profile → Record; forms generated from JSON Schema

Status: accepted; renderer choice open (spike WP-019); validation amended by ADR-0017

## Decision
- Forms are never derived from OWL directly. Layers: ontology (semantics) → **profile** (obligation, repeatable,
  order, grouping, widget, vocabulary binding, `inline`|`reference`, unit) → record.
- From one profile the backend generates: JSON Schema, UI schema, SHACL shapes, CSV template. One model, derived artifacts;
  no hand-maintained second model per layer.
- Nesting rule per property (set in the profile): `inline` = own part of the parent, stored inside the parent's JSON,
  deleted with it (identifier, dimension, material use); `reference` = separate Resource chosen from existing ones with
  "create new" in a dialog (person, institution, tool, material).
- Maximum inline depth in the UI: 3. Deeper structures must be `reference`. (Amended by ADR-0022: no fixed depth, safety cap 10, drill-down beyond level 3.)
- Concept-valued properties use the `VocabularyPicker`; which sources, schemes and branches apply is a profile binding, not ontology
  content (ADR-0008). Values are URIs plus a label snapshot and may come from external sources.
- Validation: ajv in the frontend and the same JSON Schemas in the backend; structure errors block, conformance issues only warn (ADR-0017); SHACL on RDF export.
- Users "rebuild" an ontology by **extending** a released base (own subclasses/properties, hide/relabel in the profile),
  never by editing the base. This keeps data interoperable and avoids schema migrations on existing records.

## Why
OWL is open-world and has no notion of form fields. Omeka S solves this with resource templates, SHACL with shapes.

## Decided after acceptance
- Form renderer (Q8, 2026-11-09, spike WP-019 `docs/archive/spikes/wp-019.md`): **own renderer** over the generated structure/conformance/UI schemas,
  built on react-hook-form, ajv (+ ajv-formats) and the shadcn components; not RJSF. The JSON Schema generator (WP-017) emits only the
  constructs the renderer supports (a shared, tested list). JSON Schema and SHACL generators are our own (rdflib; ADR-0019).
