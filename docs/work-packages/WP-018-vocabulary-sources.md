# WP-018: Vocabulary sources, internal adapter, picker API

Status: ready

Tier: strong   ·   Depends on: WP-014   ·   Size: M

## Goal
Concept-valued fields can search and browse any vocabulary project through one backend API; the adapter interface is ready for JSKOS/SPARQL later.

## Read first
`docs/adr/0008-*.md` § Decision, `docs/domain-model.md` § Vocabulary sources; `backend/core/services/graph.py`, `backend/core/permissions.py`.

## Tasks
1. Model `VocabularySource`; an `internal` source is created for every vocabulary project by an explicit service call (`ProjectService.create`,
   which the importers use; no signal). Deleting the project deletes its source. Title, scheme URI and visibility are read from the project, never copied.
2. `core/services/sources/base.py: VocabularyAdapter` (abstract: `search`, `roots`, `children`, `ancestors`, `get`, `capabilities`) and
   `internal.py: InternalAdapter` using `GraphService` and a trigram/ILIKE label search (PostgreSQL `pg_trgm` index on `prefLabel`/`altLabel` values).
3. API `/api/sources` (list enabled sources visible to the user), `/api/sources/{id}/search?q=&scheme=&roots=&lang=&limit=`, `…/roots`, `…/children?uri=`,
   `…/ancestors?uri=`, `…/concept?uri=`; all return `ConceptRef`. A source is visible exactly when its project is readable (`ProjectPermissions`):
   public projects for everyone incl. anonymous, private ones for members only (others 404). A binding never grants access (Q29).
4. Fill the binding hook of `RecordValidator`: a value outside the effective binding's roots → warning.

## Acceptance criteria
- Search over the seed thesaurus returns in < 100 ms locally; `ancestors` of a depth-12 concept returns the full path.
- Branch restriction: search with `roots=[X]` returns only descendants of X.
- Permission tests for private sources (member allowed, others 404).

## Tests required
Adapter unit tests, API tests incl. permissions, binding-warning test.

## Out of scope
JSKOS/SPARQL adapters (WP-060/061), source admin UI, picker component (WP-023).

## Decisions (2026-11-09, Q29)
Explicit service call instead of a signal; strict visibility; `pg_trgm` (migration `CREATE EXTENSION pg_trgm`, a trusted extension since
PostgreSQL 13, so the database owner can install it) for fuzzy label search ranked by similarity. Remote kinds are code; their endpoints are rows (admin).

## Human steps
None.
