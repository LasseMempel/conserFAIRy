# Seed data

Real data used to seed the MVP and as test input. Do not edit by hand; replace with a newer export from the owners.

| File | Content | Imported as |
|---|---|---|
| `conservationthesaurus.ttl` | LEIZA conservation thesaurus (SKOS): 1 scheme, 1024 concepts, de labels, `dcterms:creator/source` per concept, ~5 top concepts. Namespace `https://www.w3id.org/archlink/terms/conservationthesaurus/` (owned by LEIZA). Notations are not in the app alphabet. | `uploaded` vocabulary project (keeps URIs, read-only), WP-014 |
| `kur-ontologie.ttl` | KuR application ontology (OWL, draft 0.1): 30 classes, 41 properties, specializations of CIDOC CRM/CRMsci (`owl:imports crm:, crmsci:`; those files are not here, see Q16). `rdfs:seeAlso` links to the KuR metadata terms. | ontology project, base release, WP-015 |
| `kur-shapes.ttl` | SHACL shapes for the KuR classes, generated from the metadata terminology: 31 node shapes, all `sh:Warning`, uses `sh:node` nesting, `sh:qualifiedValueShape`, `sh:inversePath`. No `sh:order`/`sh:group`, no vocabulary bindings. | profile project, WP-016 |

All three files must follow `docs/import-formats.md`; the changes still needed are listed in its last section. The KuR metadata CSV in `schemas/`
is input for the generator of `kur-shapes.ttl`, not for the app.
