# ADR-0007: Vocabulary CSV uses SKOS local names

Status: accepted (2026-11-04)

## Decision
- Header = SKOS (or DCTERMS) local names, optionally with `@lang`: `notation`, `prefLabel@de`, `altLabel@en`,
  `definition@de`, `broader`, `related`, `exactMatch`, `closeMatch`, `source`, ...
- Multiple values in one cell are separated by `|`. `broader` holds the parent's notation; an empty `broader` means top concept.
  `narrower` is accepted on import and converted to `broader`.
- Required: `notation` (generated if missing), `prefLabel@<lang>` in at least one language.
- Import validation reports (not silently fixes): duplicate notations, unknown parents, cycles, orphans (empty `broader` in a
  non-top position is indistinguishable from a top concept, so show the top-level list for confirmation).
- The legacy header (`identifier`, `parent`, `translation`, ...) is not supported; offer a sample table and tutorial.
  A column-mapping wizard is backlog.
- Polyhierarchy (multiple parents) is backlog; the data model is one parent per concept in the MVP.
