# ADR-0011: Project metadata and derived (system) properties

Status: accepted (2026-11-05; concept scheme model added 2026-11-09; stored codes from files 2026-11-26, Q183, Q184)

## Decision
- **Project metadata** lives on the `Project` row (settings page, tab "Metadata"): title, description (lang maps), license, creators/contributors
  (ORCID or free text), dates, subject, provenance, plus a free `metadata` JSONB for further DCTERMS properties from a fixed picklist.
  Created/modified are system-set.
- **A vocabulary project is one concept scheme plus its concepts.** The scheme data is validated by a Pydantic model `ConceptScheme`
  (ADR-0016) and stored on the `Project` row (columns `title`, `description`, `license`, the rest in `metadata`), not as a `Resource`. The app has a
  component to view and edit it. One scheme per project and per imported file. The same pattern applies to the `owl:Ontology` header of ontology projects.
- The RDF description of a project is **generated on export**, never stored as a resource: `skos:ConceptScheme` (vocabulary), `owl:Ontology`
  (ontology), `dcat:Dataset` (documentation project) built at export only. It is built from the project metadata.
- **Derived properties are never stored in resource data and not editable**: `skos:inScheme` (= the project), `skos:topConceptOf`/`hasTopConcept`
  (= concepts without broader), `skos:narrower` (inverse of broader), `skos:notation` (= `local_id`; exception: a code the source file gave an entry is stored in `data.notation`, whether the entry
  keeps the file's address or moves to a conserFAIRy one, Q183; codes are unique per project, Q184), the URI, `rdf:type` from `Resource.type`.
  The same applies to records (project membership, profile reference). The UI shows them read-only where useful.
- **DCAT export.** An exported documentation project is described as `dcat:Dataset` (title, description, `dct:creator`/`contributor`, `dct:license`, `dct:issued`/`modified`,
  `dcat:keyword`, `dct:conformsTo` = profile/ontology release URIs, `dcat:distribution` per exported file, `dct:identifier`) to be harvestable in NFDI. It is generated
  from project metadata at export and is not part of the ontology or stored as a resource. This is backlog (WP-068) until Q15 (which DCAT profile NFDI4Objects expects) is clarified.
- Consequence for the drafts in `docs/reference/pydantic-drafts/`: `inScheme`, `hasTopConcept` and `narrower` fields are dropped from the stored model.
- Immutable once set: `local_id`/notation (a stored code too), creation date, creator. Everything else is editable until the first release; afterwards changes are
  new content in the next release (ADR-0004).
