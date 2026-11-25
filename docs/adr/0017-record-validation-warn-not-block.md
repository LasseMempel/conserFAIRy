# ADR-0017: Record validation — structure blocks, conformance warns

Status: accepted (2026-11-06); amends ADR-0003 and ADR-0010

## Context
Profiles describe recommended practice. Real documentation is incomplete; users must be able to save a record with missing "mandatory" fields.
The KuR shapes (`fixtures/seeds/kur-shapes.ttl`) already use `sh:Warning` throughout.

## Decision
- The backend derives **two JSON Schemas** from one profile (`core/services/profile_schema.py`):
  - **structure schema**: types, scalar vs. list (`repeatable`), value shapes (`{"uri","label","unverified"}`), URI/date formats, inline nesting,
    no unknown keys. **A violation rejects the write (422).** Data that fails here cannot be exported to valid RDF.
  - **conformance schema**: the structure schema plus `required` (from `obligation=mandatory`), `minItems`, recommended fields, and binding
    membership checked by the adapters. **Violations never block a write**; they are returned as `issues`.
- Every record write returns `issues: [{path, level: "violation"|"warning", code, message (i18n key)}]`. The backend stores them on the record
  (`Resource.issues`, JSONB, recomputed on every write) so lists can show "incomplete" without re-validating.
- Levels (revised 2026-11-25 by the human, Q56, WP-213): `mandatory` missing → `violation`; `recommended` missing → `warning`; a value of the
  wrong kind or outside the form's rules → `violation`; free text or a value outside the effective binding → `warning`; neither blocks.
- Frontend: ajv uses the same two schemas; the form shows structure errors at the field (save disabled) and conformance issues as non-blocking hints.
- SHACL export (ADR-0010) keeps the severity mapping; a SHACL report is information, it never blocks export or release.

## Consequences
- Domain model: `Resource.issues` (records only).
- Releases and exports of documentation projects include records with issues; the export report lists them.
