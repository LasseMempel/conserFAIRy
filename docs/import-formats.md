# Import formats

What the importers accept (WP-014, WP-015, WP-016) and what our seed files must look like. Files that deviate are imported best effort;
everything not mapped goes into the import report. The seeds in `fixtures/seeds/` are the reference examples and must follow this document exactly.

Prefixes: `skos:`, `dcterms:`, `rdfs:`, `owl:`, `sh:` (standard), `dash: <http://datashapes.org/dash#>`, `crm: <http://www.cidoc-crm.org/cidoc-crm/>`,
`cfy: <https://www.w3id.org/conserfairy/ns/profile#>` (our annotations, ADR-0019).

## § SKOS vocabulary
- Exactly one `skos:ConceptScheme` per file (files with none or several are rejected with a clear message); it maps to the project through the `ConceptScheme` model (ADR-0011), with `dcterms:title` (lang-tagged), `dcterms:license` (IRI), optional `dcterms:description`,
  `dcterms:creator`/`contributor`/`publisher`, `dcterms:subject`.
- Concepts: `skos:prefLabel` (≥ 1 language), `skos:notation` (kept as is in modes `frozen`/`continued`, re-minted in `reused`, ADR-0020), `skos:inScheme`, at most one `skos:broader`
  (MVP: no polyhierarchy). Optional: `altLabel`, `hiddenLabel`, `definition`, `scopeNote`, `note`, `example`, `related`, `exactMatch`, `closeMatch`,
  `broadMatch`, `narrowMatch`, `relatedMatch`, `dcterms:creator`, `dcterms:source` (literals), `rdfs:seeAlso` (**IRI**).
- `skos:narrower`, `hasTopConcept`, `topConceptOf`, `inScheme` are accepted but derived (ADR-0011): they are not stored.
- Deprecation (concepts, and classes/properties in § OWL ontology): `owl:deprecated true` → `status=deprecated`; `dcterms:isReplacedBy` (IRI) → `replaced_by` (ADR-0020).
- Namespace (mode `continued`): taken from `vann:preferredNamespaceUri` of the scheme if present, otherwise the longest common prefix of the concept URIs; the user confirms it.
- Everything else is reported as unknown and dropped.

## § OWL ontology
- One `owl:Ontology` with `dcterms:title`, `dcterms:license`, `owl:versionInfo`; `owl:imports` are reported, never fetched (ADR-0018).
- Classes: `owl:Class`, `rdfs:label` (de + en), `rdfs:subClassOf` (several allowed), `skos:definition`, `rdfs:comment`, `rdfs:seeAlso`.
- Properties: `owl:ObjectProperty` / `owl:DatatypeProperty` with `rdfs:label` (de + en), **one `rdfs:domain` and one `rdfs:range`**,
  `rdfs:subPropertyOf`, `skos:definition`. A range of a concept-valued property is `crm:E55_Type` (or a subclass); the vocabulary is chosen in the profile.
- When one generic property (e.g. `crm:P70_documents`) is used for different kinds of things, define a **sub-property per kind** in the ontology
  (`kur:dokumentiertZustand rdfs:subPropertyOf crm:P70_documents`). Profiles then use simple paths.

## § SHACL profile
**Header** (exactly one):
```turtle
<https://www.w3id.org/conservation/terms/shapes> a cfy:Profile ;
    dcterms:title "KuR-Standardprofil"@de, "KuR standard profile"@en ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> ;
    owl:versionInfo "0.1" ;
    cfy:ontology <https://www.w3id.org/conservation/terms/ontology> ;   # owl:Ontology IRI → ontology project
    cfy:rootShape kurshape:DokumentationShape .
```
**Node shapes:** one per class, `sh:targetClass` = an ontology class, `sh:name` (de + en). Inline parts are referenced with `sh:node`.
**Property shapes:** exactly **one `sh:property` per path** in a node shape, containing all constraints for that path:

| Item | Required | Meaning |
|---|---|---|
| `sh:path` | yes | a property IRI (no inverse or sequence paths; use CRM inverse properties such as `crm:P94i_was_created_by`) |
| `sh:name`, `sh:description` | name yes (de + en) | label and help text |
| `cfy:obligation` | yes | `cfy:mandatory` \| `cfy:conditional` \| `cfy:recommended` \| `cfy:optional`; `minCount`/`severity` must match ADR-0010 |
| `sh:minCount` / `sh:maxCount` | per obligation / `maxCount 1` = not repeatable | |
| `sh:order`, `sh:group` | yes / optional | position; `sh:PropertyGroup` with `rdfs:label` (de + en) and `sh:order` |
| value kind | yes, one of | `sh:datatype` (one datatype: `xsd:string`, `rdf:langString`, `xsd:decimal`, `xsd:integer`, `xsd:date`, `xsd:gYear`, `xsd:boolean`) → text/number/date;<br>`sh:nodeKind sh:IRI` → uri;<br>`sh:nodeKind sh:IRIOrLiteral` → text_or_uri;<br>`sh:nodeKind sh:IRI` + `cfy:binding` → concept;<br>`sh:class C` + `sh:node S` → inline entity; `sh:class C` alone → reference to a separate record |
| `cfy:binding` | concept fields | `[ cfy:scheme <scheme IRI> ; cfy:root <concept IRI>* ; cfy:select cfy:leaf\|cfy:any ; cfy:allowManual true ]`, repeatable |
| `sh:in` | optional | small fixed lists (e.g. unit IRIs for `crm:P91_has_unit`) |
| `dash:editor` | optional | widget when the default for the value kind is not enough: `dash:TextAreaEditor`, `dash:DatePickerEditor`, `dash:EnumSelectEditor`, `dash:AutoCompleteEditor`, `dash:DetailsEditor` |

Not used (reported and ignored): `sh:qualifiedValueShape`, `sh:or`/`sh:and`/`sh:xone`, `sh:inversePath`, SPARQL constraints. `sh:message` is ignored;
the app produces its own i18n messages. Inline depth ≤ 3; cycles must use a reference. Text given for a text_or_uri field whose range is an
entity is exported in CRM style (`P1_is_identified_by [ a crm:E41_Appellation ; crm:P190_has_symbolic_content "…" ]`, WP-025).

## § Changes needed in the current seeds
Delete this section once the seeds are regenerated.

**`conservationthesaurus.ttl`** — fits already, one fix:
1. `rdfs:seeAlso` has 19 string literals that are literature citations, not links; move them to `dcterms:source`
   (where the other citations already are). Keep `rdfs:seeAlso` only for real IRIs.

**`kur-ontologie.ttl`**
1. Add `rdfs:range` to all properties (only 5 of 41 have one) and keep one `rdfs:domain` each.
2. Add sub-properties for every qualified use in the shapes, e.g. for `crm:P70_documents` (Zustandserfassung, Erhaltungskonzept, Objekt,
   Umgangsempfehlungen, Gefaehrdungsbewertung, KonservatorischeBedingungen), `crm:P40_observed_dimension` (Breite, Durchmesser, Hoehe, Masse, Tiefe),
   `crm:P5_consists_of` (PhysischerZustand, Schaden), `crm:P1_is_identified_by` (Kennzeichnungsnummer), `crm:P16_used_specific_object` (Materialeinsatz);
   each with domain, range = the kur class, `rdfs:subPropertyOf` the CRM property, labels de + en.
3. Add the missing English label of `kur:hatArbeitsaufwand`.
4. Keep `owl:imports crm:, crmsci:` and provide the CRM/CRMsci RDFS files (Q16).

**`kur-shapes.ttl`** (best fixed in the generator that builds it from the KuR metadata terminology)
1. Add the `cfy:Profile` header with `cfy:rootShape kurshape:DokumentationShape`.
2. Merge the constraints per path into one property shape (today up to 7 per path, 97 paths affected).
3. Add `cfy:obligation` from `Verpflichtungsgrad`; set `minCount`/`severity` per ADR-0010 (mandatory → `sh:Violation`; it still never blocks saving).
4. Replace each `sh:qualifiedValueShape` with the new sub-property as `sh:path` plus `sh:class`/`sh:node`.
   For `crm:P14_carried_out_by` (Person or Group) use `sh:class crm:E39_Actor` instead.
5. Replace `sh:inversePath` with CRM inverse properties: `P94i_was_created_by`, `P16i_was_used_for`, `P92i_was_brought_into_existence_by`,
   `P24i_changed_ownership_through`, `P108i_was_produced_by`, `P44i_is_condition_of`, `P183i_starts_after_the_end_of`.
6. Replace `sh:or` of numeric datatypes with `sh:datatype xsd:decimal`; replace `kurshape:NamedEntityShape` with `sh:nodeKind sh:IRIOrLiteral`.
7. Add `sh:order` (row order of the terminology), `sh:group` (one `sh:PropertyGroup` per section), `sh:name` in English.
8. Add `cfy:binding` for concept-valued fields (from `tree`/vocabulary recommendation; scheme `<https://www.w3id.org/archlink/terms/conservationthesaurus>`
   with branch roots), `sh:in` with unit IRIs for `crm:P91_has_unit`, and `dash:editor` from the `type` column where needed.
9. `sh:message` may be dropped.
