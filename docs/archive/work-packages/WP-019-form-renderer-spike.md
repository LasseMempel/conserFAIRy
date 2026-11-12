# WP-019: Spike — form renderer (RJSF vs own)

Status: done

Tier: strong   ·   Depends on: WP-003   ·   Size: M (time-boxed: 3 agent sessions)

## Goal
A written decision (Q8, ADR-0003 open point) backed by a working prototype, early enough to change course before the profile and record packages.

## Read first
`docs/adr/0003-*.md`, `docs/adr/0017-*.md`, `docs/domain-model.md` § Resource data format (concept values), `frontend/src/components/ui/`.

## Tasks
1. Hand-write a fixture structure/conformance/UI schema in `frontend/src/spikes/form/fixtures/` with: nested inline object (depth 3), repeatable array of
   objects, `reference` field with "create new" dialog stub, concept field with a picker slot (stub returning fixed `ConceptRef`s), unit + number, date.
2. Prototype A: `@rjsf/core` + `@rjsf/shadcn` (or custom widgets), ajv8 with both schemas (errors block, warnings as hints).
   Prototype B: a small own renderer over the same schemas with shadcn components and react-hook-form.
3. Compare in `docs/archive/spikes/wp-019.md`: lines of code, how custom widgets plug in, warning display, i18n of labels/messages, bundle size, accessibility.
4. Recommend one; the losing prototype is deleted before the package ends.

## Acceptance criteria
- Both prototypes render the fixture and show warnings without blocking save; the decision document has a clear recommendation.

## Tests required
One RTL test per prototype: fill a field, see a warning disappear.

## Out of scope
Backend integration, real profiles.

## Human steps
Decide Q8 based on the spike document; update ADR-0003 (or let the agent do it after your decision).
