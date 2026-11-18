# WP-166: Record URIs of other projects resolve

Status: draft

Tier: strong+review   ·   Depends on: WP-141   ·   Size: S (one commit series)

## Goal
Another project's record address (`BASE_URI + slug + "/" + word + "/" + id`) resolves to that record, so `{uri}` picks and `sameAs`
rows get their `target` and are detached when the record is deleted or moves (Q127). `UriBuilder.parse` gets the shape WP-102 needs
for organisation segments, so it changes only once.

## Read first
`docs/archive/decided-questions.md` Q127; `docs/adr/0028-records-are-things-forms-are-views.md` § 2, § 6, § 7;
`backend/core/services/identifiers.py` (`UriBuilder.parse`); `backend/core/services/links.py` (`LinkBuilder.resolve_uri`, `_defining`);
`backend/core/services/importers/ontology.py` (`_reference_platform_elements`); `backend/core/schemas/words.py` (`RESERVED_WORDS`);
`backend/core/services/record_links.py`; `backend/core/services/graph.py` (`detach_foreign_links`).

## Seams
- Ontology import (`_reference_platform_elements`) reads `parse`: a record address in an ontology file must still be refused, never
  reused as an element → `core/tests_*ontology*import*` case with a record URI.
- Concept and class links (`LinkBuilder` for non-record sources) read `resolve_uri`: they must not resolve to a record (D2) → links test.
- Connections (`entry_connections.py`) count resolved rows by `target` and unresolved by URI: both still count once → connections test.
- `RecordMoves` and record delete already call `detach_foreign_links`; now they find rows → record move/delete test with a pick from
  another project.
- Version IRIs (`…/slug/version/1.0`) must stay unparseable as records → `parse` test.

## Tasks
1. `UriBuilder.parse` returns a `PlatformAddress` named tuple `(segment, slug, local_id)`; `segment` is always `None` here (WP-102
   fills it). Accepted shapes below `BASE_URI`: `slug/local_id` and `slug/word/id` (`local_id = "word/id"`); `slug/version/…`, empty
   segments, more segments, queries and fragments give `None`. Update both callers to the named tuple.
2. `words.py`: `version` joins `RESERVED_WORDS` (`profile.word_reserved`); `free_word` already skips reserved words.
3. `LinkBuilder._defining`: a `word/id` local id resolves only for record sources (D2) and only to a record of a visible documentation
   project, released or not (D1); notations keep today's rule (latest release only, Q82).
4. Ontology import: a parsed `word/id` is refused like any unknown element (same message, no existence leak).
5. Tests: `parse` table (with/without word, `version`, extra segments, look-alike hosts); a `{uri}` pick and a `sameAs` row to another
   project's record get `target`; delete and address move of that record detach them; a private project's record stays unresolved for
   a stranger; reserved word `version` refused by the profile schema.
6. `docs/STATUS.md` (records line: drop "never resolve yet, Q127"), `CHANGELOG.md`.

## Acceptance criteria
- A record of project `b` picks `…/a/object/V1` of public project `a`: its `ResourceLink` row has `target` = that record.
- Deleting or moving `a`'s record leaves the row with `target_uri` only; the picking record's data is unchanged.
- `…/a/version/1.0` and `…/a/object/V1/x` parse to `None`; a class form with word `version` is refused.
- An ontology file naming `…/a/object/V1` is refused on import with the unknown-element message.

## Tests required
As task 5; existing `parse`, links, record-link and ontology-import tests stay green.

## Out of scope
Organisation segments (WP-102). Re-resolving existing unresolved rows (D3). Attaching rows when a record is created later at an
address someone already linked to (stays unresolved until the linking record is saved again, as for elements today).

## Review focus
`parse` refuses everything outside the two shapes; a private record is never a target for a non-member (no existence leak through
`target`); non-record sources never resolve to a record.

## Decisions
- D1 Another project's record resolves whether or not it is in a release (the pick search offers unreleased records; ADR-0025 B4
  covers vocabulary content only). Recommendation: yes.
- D2 Only record sources (record data, `sameAs`/`seeAlso`) resolve to records; concept/class links to a record address stay
  unresolved URIs. Recommendation: yes.
- D3 No data migration for rows that are unresolved today; dev databases are reset (`make db-reset && make demo`). Recommendation: yes.

## Human steps
None.

## Result

## Review
