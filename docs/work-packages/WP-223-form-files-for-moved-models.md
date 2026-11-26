# WP-223: Form files made for a data model that moved

Status: draft

Tier: strong+review   ·   Depends on: WP-219   ·   Size: S (one commit series)
<!-- +review: changes the SHACL profile import (`backend/core/services/importers/profile.py`). -->

## Goal
A form file (SHACL) written for a data model's old addresses imports against that model after it moved to conserFAIRy addresses
(WP-219): the model's old ontology address and its entries' old addresses (the matches WP-219 writes) are translated to the new
ones, and the report says how many were translated. Forms themselves define no entry addresses, so nothing else moves (Q177).

## Read first
`backend/core/services/importers/profile.py` (`ProfileImportService.prepare`); `backend/core/services/releases.py`
(`ReleaseService.resources_by_uri`); `backend/core/services/importers/base.py` (import report shape after WP-219);
`docs/adr/0019-profile-projects-and-shacl-exchange.md` index line.

## Seams
- Lookup by URI (Q80) gains a second key (old address → entry); a URI that is both a current address and an old one resolves to
  the current one; `core/tests_profile_roundtrip.py`, `core/tests_profiles.py`.
- The ontology project is found by its current URI, else by the old ontology address recorded in its import report (WP-219).
- Bindings to vocabularies that moved: their old scheme address the same way (vocabulary sources by scheme URI).
- Profile export always writes the current addresses; a round trip of an exported form is unchanged.

## Tasks
1. `prepare`: map old → new for ontology IRI, class and property IRIs (from the release's entries' `equivalentClass` /
   `equivalentProperty`, only own entries) and scheme IRIs of bindings (from the vocabulary's import report).
2. Report: `translated: n` with the list (old → new).
3. pytest: a form file for the old `example.org` model imports after the move; a file that already uses the new addresses is
   unchanged; a foreign `equivalentClass` (to an entry of another model) is never used for translation.
4. `CHANGELOG.md`; `docs/STATUS.md` Profiles line.

## Acceptance criteria
- The KuR-style example: model imported with conserFAIRy addresses, then its form file → every field resolves, no "outside the
  model" errors.

## Tests required
As in Task 3; the import endpoint permission tests stay green (no new endpoint).

## Out of scope
Record data that names old addresses (documentation import WP-041 reads the pinned form, not file addresses).

## Review focus
Only own entries' matches translate; a user cannot point a form at another project's entry by writing a match.

## Decisions
None of its own: whether it is in this batch is WP-219 D4.

## Human steps
None.

## Result
