# ADR-0019: Profile projects; SHACL is the profile exchange format

Status: accepted (2026-11-06)

## Context
Several profiles can exist for one ontology, and public profiles should be reusable and adaptable by other users. Users want to start documenting
from three files: a SKOS vocabulary, an OWL ontology and a SHACL shapes file. OWL cardinality restrictions are open-world (a missing value is not an
error, it is inferred to exist) and would mix documentation rules into the domain model; SHACL is the W3C standard for closed-world validation and
application profiles (used by DCAT-AP and NFDI services) and is validated with `pyshacl`. ShEx has less tooling; JSON Schema is not RDF.

## Decision
- **A profile is a project of kind `profile`** with members, visibility and releases like any other project. It references one ontology release.
  An ontology can have many profiles. A documentation project pins a **profile release**.
- **Reuse:** any logged-in user may pin a public released profile, bind public vocabularies and use public ontologies. To adapt a profile, a user
  **derives** it: a new profile project copied from a release (`derived_from`), editable by its owner.
- **Exchange format = SHACL** as specified in `docs/import-formats.md § SHACL profile`: standard SHACL core (`sh:path`, `sh:minCount`, `sh:maxCount`,
  `sh:datatype`, `sh:nodeKind`, `sh:class`, `sh:node`, `sh:in`, `sh:name`, `sh:description`, `sh:order`, `sh:group`), DASH editor IRIs for widgets
  (`dash:editor`, read as IRIs only, no library), and a small annotation vocabulary `cfy:` (namespace `https://www.w3id.org/conserfairy/ns/profile#`)
  for what SHACL cannot say: profile header, obligation, vocabulary bindings (units are a normal field with `sh:in` or a binding).
- **Round trip:** a profile is imported from such a file (`ShaclProfileImporter`) and exported to the same format (`ShaclProfileWriter`, rdflib).
  The JSON `fields` in the database are the working copy; JSON Schemas (ADR-0017) and SHACL are generated from them.
- **Three-file setup:** uploading a SKOS file, an OWL file and a SHACL profile creates a vocabulary, an ontology and a profile project in one flow;
  bindings in the shapes resolve to the uploaded vocabulary by scheme URI.
- Files from others that use SHACL outside this subset are imported best effort; everything not mapped is listed in the import report.
- Validation of exported records uses `pyshacl` (dependency added by the package that needs it).

## Consequences
- Domain model: `Project.kind` gains `profile`; `Profile` is one-to-one with its project; documentation projects pin a `Release`.
- The seed files in `fixtures/seeds/` must follow `docs/import-formats.md`; changes needed are listed there.
