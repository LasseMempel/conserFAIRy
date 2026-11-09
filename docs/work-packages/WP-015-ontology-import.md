# WP-015: Ontology import from a local RDF file

Status: draft

Tier: strong+review (file parser)   ·   Depends on: WP-014   ·   Size: M

## Goal
A user uploads an OWL/RDFS file and chooses frozen, continued or reused (ADR-0020); the app creates an ontology project with classes and properties as
Resources (canonical URIs), an import report and, for frozen/continued, a base release. `kur-ontologie` is installed with one command.

## Read first
`docs/adr/0014-*.md` § Decision and § Elements of imported ontologies, `docs/adr/0020-*.md` (whole), `docs/adr/0018-*.md` § Uploads and parsers;
`docs/domain-model.md` § Resources and links, § Import and export formats; `docs/import-formats.md` § OWL ontology;
`backend/core/services/importers/skos.py` (reuse its parsing/size-limit helpers; extract a shared base class instead of copying).

## Tasks
1. Pydantic models + registry entries for `owl:Class`, `owl:ObjectProperty`, `owl:DatatypeProperty` (ADR-0016): `label`, `comment`, `definition`
   (lang maps), `subClassOf`/`subPropertyOf`, `domain`, `range` (references), `seeAlso`.
2. `core/services/importers/owl.py: OwlImporter`: classes, object/datatype properties, labels, comments, `skos:definition`, hierarchy, domain/range.
   `local_id` = full URI. References to terms outside the file (e.g. `crm:E54_Dimension`) are stored as `{"uri": …}` links.
3. Modes: `frozen` (read-only, base release), `continued` (editable, base release, new elements minted in the original namespace),
   `reused` (new ontology URI `UriBuilder.project_uri`; imported elements keep their URIs, are read-only for writes and can only be removed —
   never deprecated, also after a release; no base release, source recorded in `provenance`). `owl:Ontology` header model (title, license,
   versionInfo, …) in `core/schemas/` like `ConceptScheme`; `owl:deprecated`/`dcterms:isReplacedBy` imported as in WP-014.
4. Import report: counts, ignored axioms (restrictions, unions, …) by kind, `owl:imports` targets with "resolved" (an ontology project with that
   ontology IRI exists → added to `Project.imports`) or "unresolved", external terms referenced.
5. API `POST /api/projects/import/ontology` (multipart, with `mode` and optional `namespace` as in WP-014) and command `seed_ontology <file> --slug <slug>`; base release via `ReleaseService`.

## Acceptance criteria
- `seed_ontology fixtures/seeds/kur-ontologie.ttl --slug kur` imports all classes and properties of the (regenerated) seed; `crm:`/`crmsci:` imports are reported as unresolved.
- `GraphService.ancestors` of `kur:Breite` over `subClassOf` returns `crm:E54_Dimension` (as external URI).
- Network blocked during tests; `owl:imports` is never fetched.
- `reused`: the project URI is new, element URIs are unchanged; editing an imported element returns 409, removing it returns 204 also after a release.

## Tests required
Importer unit tests with small fixtures, security cases as in WP-014, API permission test.

## Out of scope
Ontology extension (WP-053), remote sources (WP-067), UI (WP-020/021).

## Review focus
Shared parser base class (no copy of WP-014 code), network isolation.

## Human steps
Q16: provide CIDOC CRM / CRMsci RDFS files if CRM labels are wanted in the MVP (then import them first as ontology projects).
