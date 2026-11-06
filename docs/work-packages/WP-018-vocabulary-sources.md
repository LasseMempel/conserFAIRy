# WP-018: Vocabulary sources, internal adapter, picker API

Status: draft

Tier: strong   ·   Depends on: WP-014   ·   Size: M

## Goal
Concept-valued fields can search and browse any vocabulary project through one backend API; the adapter interface is ready for JSKOS/SPARQL later.

## Read first
`docs/adr/0008-*.md` § Decision, `docs/domain-model.md` § Vocabulary sources; `backend/core/services/graph.py`, `backend/core/permissions.py`.

## Tasks
1. Model `VocabularySource`; an `internal` source is created for every vocabulary project (signal or service call in the importers).
2. `core/services/sources/base.py: VocabularyAdapter` (abstract: `search`, `roots`, `children`, `ancestors`, `get`, `capabilities`) and
   `internal.py: InternalAdapter` using `GraphService` and a trigram/ILIKE label search (PostgreSQL `pg_trgm` index on `prefLabel`/`altLabel` values).
3. API `/api/sources` (list enabled sources visible to the user), `/api/sources/{id}/search?q=&scheme=&roots=&lang=&limit=`, `…/roots`, `…/children?uri=`,
   `…/ancestors?uri=`, `…/concept?uri=`; all return `ConceptRef`. Private vocabulary projects only for their members.
4. Fill the binding hook of `RecordValidator`: a value outside the effective binding's roots → warning.

## Acceptance criteria
- Search over the seed thesaurus returns in < 100 ms locally; `ancestors` of a depth-12 concept returns the full path.
- Branch restriction: search with `roots=[X]` returns only descendants of X.
- Permission tests for private sources (member allowed, others 404).

## Tests required
Adapter unit tests, API tests incl. permissions, binding-warning test.

## Out of scope
JSKOS/SPARQL adapters (WP-060/061), source admin UI, picker component (WP-023).

## Human steps
None.
