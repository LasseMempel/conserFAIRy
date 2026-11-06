# ADR-0009: Provenance and rights — pragmatic rules

Status: accepted (2026-11-05); the list of open licenses is open question Q14

## Decision
- **Rights are tracked per project, not per concept.** Every vocabulary, ontology and documentation project has a `license` (URI from a short
  picklist: CC0, CC BY 4.0, CC BY-SA 4.0, ODC-By, other URL) and a `provenance` list of `{source_uri, title, license, attribution, retrieved_at}`.
  Per concept the only trace is `skos:exactMatch` to the original.
- **What is copied when deriving** (RDF import into a native project, Frankenvok):
  - always: `prefLabel`, `altLabel`, hierarchy within the copied set, `exactMatch` to the original;
  - `definition`/scope notes: only if the source license is on the open list (e.g. CC0, CC BY, ODC-By); otherwise left empty;
  - creators/contributors of the source are not copied per concept; they appear in the project's `provenance` attribution text.
- **License of sources:** read from the adapter or the dump's metadata (`dct:license`); if absent the user selects it in the import dialog
  (default `unknown`). Known presets: Getty (ODC-By 1.0, attribution required), Wikidata (CC0).
- **No hard failures on export.** Exports always work. They embed the project license and attribution lines for all provenance entries
  (`dct:license`, `dct:source`, `dct:bibliographicCitation`).
- **Publish gate instead.** Setting a project public or creating a release requires a license. If any provenance entry has license `unknown`
  or is not on the open list, the owner must confirm once that they may publish ("rights confirmed"); the confirmation is stored with user and date.
  Share-alike sources trigger a visible warning if the project license differs. The app does not interpret license law beyond that.
- **Mappings as support** (backlog, WP-066): SSSOM TSV export and match suggestions. Until then `exactMatch` is created automatically when deriving.

## Why
Per-concept rights metadata is too heavy for the target users. Labels and structure are the useful, low-risk part; definitions are copied only
when the license clearly allows it. A publish gate protects the platform without blocking work.

## Consequences
- `Project` gets `license`, `provenance`, `rights_confirmed_by/at` (domain model). Import and Frankenvok dialogs ask for source license when unknown.
- The open-license list and its mapping to attribution text must be maintained (Q14).
