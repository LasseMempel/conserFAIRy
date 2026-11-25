# WP-179: OWL export of an ontology project and release

Status: ready   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-025, WP-036   ·   Size: M (one commit series)
<!-- +review: new endpoints (AGENTS.md § Security-sensitive areas). Depends on 036 for the shared `ResourceRdfWriter` (036 D1). -->

## Goal
An ontology project, live and per release, downloads as OWL in Turtle, JSON-LD and RDF/XML: ontology header (title, version,
`owl:versionIRI`, licence, `owl:imports` of the built-on releases), classes, properties with domain and range (one class or
`owl:unionOf`, ADR-0029 § 5), inverses (stored once, written once, ADR-0029 § 6), sub-class/-property links, equivalences,
deprecation and replacements; elements taken in from built-on releases (foreign, ADR-0032 § 5) only declared by their URI, their
version pinned once by `owl:imports <version IRI>` in the header (D3, D4). The round trip through the OWL importer is the test.

## Read first
`docs/import-formats.md` § OWL ontology; `backend/core/services/importers/owl.py` (module docstring, `HANDLED_*`);
`backend/core/services/importers/owl_lists.py`; `backend/core/schemas/owl.py`; `docs/adr/0025-platform-uris-versions-and-upgrades.md`
§ B2, B3; `docs/work-packages/WP-036-vocabulary-export.md` § Tasks 1, 3; `backend/core/services/identifiers.py` (`UriBuilder`, version IRI).

## Seams
- Shared writer of WP-036 (`ResourceRdfWriter`): OWL specifics (union lists, inverse once, header, `isDefinedBy`) are added by kind;
  `tests_vocabulary_export` stays green.
- Importer as oracle: export → `OwlMapper` → same classes, properties, lists, inverses, deprecations; ignored-axiom count 0 for an
  exported file (the export writes nothing the importer ignores, except what D2 allows).
- Version IRIs: platform projects computed (`BASE_URI + slug + /version/ + v`), foreign ones stored (ADR-0025 B2): both from
  `UriBuilder`, never rebuilt.
- Frozen (imported) ontologies export their stored state, CRM included; their size (CRM ~ 400 elements) goes through the same
  cache-after-permission path as the record export.
- Foreign vs own: an element is foreign when its URI lies outside the project's namespace (ADR-0032 § 2); the writer reads
  `UriBuilder`, not `origin`, so WP-206 (queue line 2) changes nothing here.
- WP-183 later adds `owl:allValuesFrom` restrictions to this writer (Q138); nothing of it here.
- Profile SHACL export (`/profile/shapes.ttl`) is separate and unchanged.

## Tasks
1. `core/services/exporters/ontology.py`: header + elements via `ResourceRdfWriter`; `owl:unionOf` lists for several domain/range
   classes; `owl:inverseOf` once per pair; taken foreign elements as a bare declaration (D4); formats `ttl`, `jsonld`, `xml` (`FORMATS` grows).
2. API: the `/rdf` and `/releases/{version}/rdf` routes of WP-036 (Q151) answer ontologies with OWL (`format=ttl|jsonld|xml`).
3. Frontend: download menu on the ontology's classes page and on each release; `lib/export-urls.ts`.
4. `docs/import-formats.md` § OWL ontology: one paragraph "Export" (what is written); `docs/STATUS.md` (exports line), `CHANGELOG.md`.

## Acceptance criteria
- The KuR data model exports as Turtle; importing that file as a new frozen ontology gives the same classes, properties, union lists
  and inverses (round-trip test on the seed).
- CIDOC CRM (seeded, frozen) exports as RDF/XML and parses with rdflib.
- A release export equals the snapshot; a private ontology's export is 404 for strangers.

## Tests required
Round trip on a small ontology with every construct (union, inverse pair, deprecated + replaced, taken copy, equivalence) and on
the KuR seed; formats parse; endpoints: permission tests (viewer allowed, stranger 404, anonymous public allowed), wrong kind 422.

## Out of scope
Restrictions (WP-183). Inferred statements (WP-143). Package export (WP-194). Resolver (WP-038).

## Review focus
Permission before cache; RDF/XML output of user-supplied labels (rdflib escapes; no string-built XML, ADR-0018); file names from
validated slugs/versions only.

## Decisions
- D1 **RDF/XML too:** yes (in the batch list, human 2026-11-25): Protégé and older tools expect it; rdflib writes it.
- D2 **Own elements: every stored registry field is written**; a round trip may report them as known data, not as ignored axioms.
- D3 **Decided (human 2026-11-25): `owl:imports` cites the version IRI of each built-on release** (OWL 2: importing by version IRI pins the
  version for all of that model's terms at once; the seeded CRM files carry `owl:versionIRI`). A built-on release without a stored
  version IRI is cited by its conserFAIRy version IRI (`UriBuilder`, ADR-0025 B2), which always exists.
- D4 **Decided (human 2026-11-25, closes Q79): taken-in foreign elements are written as a bare declaration** (`<E22> a owl:Class`, no labels,
  definitions or `rdfs:isDefinedBy`): they are defined at their source, the header pins the version (D3), and our file never
  defines another model's URIs a second time (ADR-0025 B1).

## Human steps

## Result

## Review
