# ADR-0022: No fixed inline depth for profile sections

Status: accepted (2026-11-09, confirmed by the human); amends ADR-0003 § "Maximum inline depth in the UI: 3"

## Context
ADR-0003 limited inline nesting to 3 levels and required deeper structures to be references. Real documentation profiles will nest deeper
(KuR already reaches level 3: Dokumentation → Zustandserfassung → Zustand → Schaden), and users want to model what they document.

## Decision
- Profiles and records have **no fixed inline depth**. A technical safety cap of 10 section levels guards against runaway or malicious files;
  deeper sections and cycles are imported as references and listed in the import report.
- The form renderer (WP-024) shows the first 3 levels inline; deeper sections open as a drill-down (nested dialog or sub-panel with a breadcrumb)
  inside the same record. Storage stays one JSON document per record.
- Cycles always need a reference (a record cannot contain itself).

## Why
The limit was a UI concern; drill-down solves the UI without restricting the model. A cap still protects parsers and the form from abuse.

## Consequences
- WP-016 importer: cap 10, cycle guard. WP-024: drill-down beyond level 3. `docs/import-formats.md § SHACL profile` updated.
