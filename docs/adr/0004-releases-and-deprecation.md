# ADR-0004: Releases as snapshots, deprecation instead of version control

Status: accepted (2026-11-04; replacement and "published" refined by ADR-0020 on 2026-11-09)

## Decision
- No diff/merge version control. Three mechanisms instead:
  1. Append-only change log (who, when, JSON patch) — falls out of the suggestion mechanism; shown per resource.
  2. Deprecation: published resources (= contained in a release, ADR-0020) are never deleted; `status=deprecated`, optional `replaced_by`
     as a reference to a resource of the same project or any external URI (export: `owl:deprecated true`, `dct:isReplacedBy`; the property
     is `isReplacedBy`, not `replacedBy`). Imported `owl:deprecated`/`dct:isReplacedBy` are kept. No date or reason is stored.
  3. Release = immutable JSON snapshot with a version string, created by editor/owner.
- Documentation projects can pin only released ontology/profile/vocabulary versions; exports are reproducible.

## Consequences
- Draft projects may be deleted; projects with a release may not.
- Moving to a newer release of an ontology is a deliberate action (migration helper later, not MVP).
