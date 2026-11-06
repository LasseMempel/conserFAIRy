# ADR-0012: Concept property registry and vocabulary UI

Status: accepted (2026-11-05, amended 2026-11-06 by ADR-0016)

## Decision
- **Validation.** Invalid data can exist only in `staging` (ADR-0002), where the table shows errors at the cells. After the first commit every write is
  validated server-side and rejected if it violates a rule (duplicate notation, missing or unknown parent, hierarchy cycle, invalid value). The same
  validation service (WP-011, report endpoint WP-031) serves import, editing and release.
- **Property registry.** One code-side registry lists every property a concept can carry (SKOS, DCT, FOAF/schema.org such as `foaf:depiction`/`schema:image`).
  Per property: IRI, namespace group, datatype, language-tagged yes/no, multi-valued yes/no, editable or derived, default visibility, CSV header.
  Table columns, edit form, CSV import/export headers (ADR-0007) and RDF export are all driven by this registry. The registry is read from the Pydantic models
  (ADR-0016); there is no second list.
- **Relations.** Only `skos:broader` is stored and editable (single parent in the MVP; polyhierarchy is backlog). `narrower` is derived and read-only; changing a concept's `broader` manually (form, tree "move to…", drag & drop) updates the parent's child list automatically
  (child list in the detail view). On import `narrower` is accepted and converted to `broader`; deriving a missing `broader` from a `narrower` given only on the
  parent is part of that conversion. `skos:related` (symmetric) is stored once and shown from both sides (backlog UI).
- **Table view (default).** Columns can be shown or hidden through a column picker grouped by namespace (SKOS, DCT, FOAF/schema). Defaults: notation, prefLabel,
  broader, definition, status. The choice is a per-user, per-project preference (browser storage is enough in the MVP). Multi-valued cells show joined values
  and edit in a popover.
- **Languages.** Languages are a project setting (`languages`, default de, en; adding one makes it selectable). The table shows one language at a time
  (language switch for the whole table) plus an optional second language column for translating. A missing value in the selected language is shown as the
  fallback value in grey italics; a filter "without translation in <lang>" exists. CSV keeps one column per language (`prefLabel@de`) as in ADR-0007.
- **Views.** Table, indented tree and sunburst are views of one vocabulary. In tree and sunburst, a click on a node or label opens the concept detail
  view (own route `/p/:slug/c/:notation`) with properties, comments and change suggestions.

## Consequences
- WP-032 (table) gains column picker, language switch and registry; WP-035 (detail view) becomes a routed page.
