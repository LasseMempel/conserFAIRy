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
- Fallbacks (WP-120, ADR-0029 § 1; every upload, dry run and edition): no `dcterms:title` → `dc:title`, else `rdfs:label`, else the
  ontology's short name as it is (last segment of its IRI, e.g. `crmsci`). A prose `owl:versionInfo` ("RDFs Implementation … of
  CIDOC-CRM 7.1.3") → the last segment of `owl:versionIRI` if that is a valid version (`7.1.3`); the prose is kept as the header's
  `versionInfo` (shown under technical details); without a usable version IRI the file is refused as before. Report: `version_source`
  (`versionInfo` | `versionIRI` | `default`). An `rdfs:comment` or `skos:definition` over 10,000 characters is cut at the last paragraph
  end (else sentence end) before 2,000 characters and ends with " …" (report: `shortened_texts`, `shortened_texts_total`); other
  overlong values are still refused. An `owl:imports` version IRI of a version that is not here stays `unresolved` (never guessed, Q110);
  only `seed_cidoc` names stand-ins for the unshipped CRM 7.1.2 and CRMsci 2.0 (status `other_version`).
- Classes: `owl:Class`, `rdfs:label` (de + en), `rdfs:subClassOf` (several allowed), `skos:definition`, `rdfs:comment`, `rdfs:seeAlso`.
- Properties: `owl:ObjectProperty` / `owl:DatatypeProperty` with `rdfs:label` (de + en), **one `rdfs:domain` and one `rdfs:range` each, a named
  class or `[ owl:unionOf (A B …) ]` of named classes** (stored as a list with union meaning, at most 50 classes, longer is refused:
  `owl.union_too_long`; counted as `union_domains`/`union_ranges`; ADR-0029 § 5). Several `rdfs:domain` (or `rdfs:range`) statements mean
  intersection in RDFS and are refused; other class expressions (nested, intersections, restrictions) are ignored axioms. Missing domain or
  range is listed in the import report (Q28). The ontology export (WP-179) writes a list of two or more as `owl:unionOf`.
  Also `rdfs:subPropertyOf`, `skos:definition`.
- Kept between named elements (WP-133): `owl:inverseOf` (at most one per property, naming a property; else refused:
  `owl.inverse_several`, `owl.inverse_not_property`; CRM states both directions, both are kept), `owl:equivalentClass` and
  `owl:equivalentProperty` (lists, "same as"). With a blank node as object (a class expression) they stay ignored axioms. A range of a concept-valued property is `crm:E55_Type`
  (or a subclass); the vocabulary is chosen in the profile.
- RDFS terms are read as well: `rdfs:Class` as a class, `rdf:Property` as a datatype property if its range is `rdfs:Literal` or an `xsd:` datatype,
  otherwise as an object property.
- **Export** (WP-179; `/rdf` and `/releases/{v}/rdf`, `format=ttl|jsonld|xml`): one `owl:Ontology` with the stored header
  fields, `vann:preferredNamespaceUri` (not for frozen projects, Q165), `owl:versionInfo` and `owl:versionIRI` of a release (a kept
  prose `versionInfo` instead of the version) and `owl:imports <version IRI>` per built-on release the caller can read (else its
  conserFAIRy version IRI); own elements with every stored field, domain/range of two or more classes as `[ a owl:Class ;
  owl:unionOf (…) ]`, `owl:inverseOf` as stored (one side), deprecated ones with `owl:deprecated` and `dcterms:isReplacedBy`;
  elements taken in from built-on releases only as `<uri> a owl:Class` (or property), no labels (D4). Every entry of a frozen
  project is written as its own. This importer reads the file back to the same elements with no ignored axioms.
- Form details stay out of the ontology: a generic property (e.g. `crm:P70_documents`) used for different kinds of things needs no sub-property per
  kind; the profile qualifies the path step by class (Q28, WP-016).

## § SHACL profile
**Header** (exactly one):
```turtle
<https://www.w3id.org/conservation/terms/shapes> a cfy:Profile ;
    dcterms:title "KuR-Standardprofil"@de, "KuR standard profile"@en ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> ;
    owl:versionInfo "0.1" ;
    cfy:ontology <https://www.w3id.org/conservation/terms/ontology> ;   # owl:Ontology IRI → ontology project
    cfy:rootShape kurshape:DokumentationShape .
kurshape:DokumentationShape sh:order 0 .   # place of the page in the form's page order
```
**Class forms** (ADR-0028 § 3, WP-134): each `cfy:rootShape` is the node shape of one class form; the export writes one per class form
with `sh:order` = its place in the page order (the order the pages were added, WP-172 D2); the import keeps that order (root shapes
without `sh:order` count as 0, ties by shape IRI). No page comes first: an older file's `cfy:defaultShape` is ignored, as are
`cfy:word` and `cfy:identifierField`. A class form is named by its `sh:targetClass` (ADR-0031 § 3); records get notations. Two
root shapes with the same `sh:targetClass` are refused (`shacl.class_twice`).
**Relations** (WP-142, ADR-0028 § 3, WP-227): a property shape whose `sh:node` is a root shape links records of two class forms; the
import never walks into the linked root shape. Nothing names a mode: the path's direction says where the link is stored, a forward
last step in this record, an inverse one in the target records (read back; `sh:minCount` from its obligation). Such an inverse
relation needs the forward field in the target's root shape (the reversed path to this root shape), else `shacl.list_without_back`.
A `cfy:nesting` of older files is ignored with a note. A `sh:node` to a named shape that is no root shape is a section (a part); an
entity field with `sh:class` alone is a relation when its class has a root shape, else a part without fields. A path never continues
behind a step to a class with a root shape, and an inverse step to one comes only first and last (`profile.path_through_page`,
`profile.inverse_link_in_part`). Property groups are file-wide: on import each class form gets the groups its fields use, the first
page also the unused ones.
**Node shapes:** one per class, `sh:targetClass` = an ontology class, `sh:name` (de + en). Inline sections are referenced with `sh:node`.
**Property shapes** (relaxed path model, Q28; generated by `fixtures/build/build.py`): exactly **one `sh:property` per path step and class**
in a node shape, containing all constraints for that step.
- **Field** = a property shape with `sh:name`. Its path is the chain of steps from the node shape down to it.
- **Intermediate step** = a property shape without `sh:name` that has `sh:class C` and `sh:node [ … ]` (a blank node shape with the next steps),
  e.g. `crm:P4_has_time-span` → `crm:E52_Time-Span` → `crm:P82_at_some_time_within`. Its class is kept for the RDF export.
- **Qualified step:** when several shapes of one node shape use the same step for different classes (e.g. `crm:P70_documents` → `kur:Objekt`,
  `kur:Zustandserfassung`, …), each puts `sh:class`/`sh:node` into `sh:qualifiedValueShape` and uses `sh:qualifiedMinCount`/`sh:qualifiedMaxCount`
  instead of `sh:minCount`/`sh:maxCount` (`sh:qualifiedMinCount 0` when there is no other count).
- **Value shape** (WP-213, ADR-0010): the app writes a field's value constraints (`sh:datatype`, `sh:nodeKind`, the term class
  `sh:class`, `sh:in`) in a second property shape without `sh:name` on the same path, with its own `sh:severity` (Violation; term
  fields Warning); the field's shape keeps name, obligation and counts (severity by obligation). A qualified step's value shape is
  `sh:qualifiedValueShape [ sh:class C ; sh:not [ … ] ] ; sh:qualifiedMaxCount 0`. A field with inner steps holds its own literal
  value in `rdf:value`: its value shape has `sh:property [ sh:path rdf:value ; … ]` (and `sh:minCount 1` there when it is mandatory
  or recommended). A URI or term field with inner steps is the node of its address (Q172 b, WP-218): its value shape has
  `sh:property [ sh:path rdf:value ; sh:nodeKind sh:IRI ]` (a value that is no address, Violation) and no plain `sh:nodeKind`;
  a missing value (mandatory or recommended) is `sh:qualifiedValueShape [ sh:nodeKind sh:BlankNode ; sh:property [ sh:path rdf:value ;
  sh:maxCount 0 ] ] ; sh:qualifiedMaxCount 0` with the obligation's severity (a term field also needs no `rdfs:label`, and its free
  text, a blank node with `rdfs:label`, is a Warning the same way). On import every value shape is read into the field with the same
  step, whatever the order; one without such a field is reported. Constraints on the field's shape itself (hand-written files) are
  read as before.

| Item | Required | Meaning |
|---|---|---|
| `sh:path` | yes | a property IRI or `[ sh:inversePath <property IRI> ]` (no sequence paths; chains use intermediate steps) |
| `sh:name`, `sh:description` | name yes (de + en) | label and help text |
| `cfy:obligation` | yes | `cfy:mandatory` \| `cfy:conditional` \| `cfy:recommended` \| `cfy:optional`; `minCount`/`severity` must match ADR-0010 |
| `sh:minCount` / `sh:maxCount` | per obligation / `maxCount 1` = not repeatable | on the step that carries the cardinality (may be an intermediate step); qualified steps use the `sh:qualified…` counts |
| `sh:order`, `sh:group` | yes / optional | position; `sh:PropertyGroup` with `rdfs:label` (de + en) and `sh:order` |
| value kind | yes, one of | `sh:datatype` (one datatype: `xsd:string`, `rdf:langString`, `xsd:decimal`, `xsd:integer`, `xsd:date`, `xsd:gYear`, `xsd:boolean`) → text/number/date;<br>`sh:nodeKind sh:IRI` → uri;<br>`sh:nodeKind sh:BlankNodeOrIRI` → text_or_uri (an IRI, or a name exported CRM style as below);<br>`sh:nodeKind sh:IRI` + `cfy:binding` → concept (with `sh:class T`: T is its term class, `target_class`);<br>`sh:class C` + `sh:node S` → inline entity; `sh:class C` alone → reference to a separate record |
| `cfy:binding` | concept fields | `[ cfy:scheme <scheme IRI> ; cfy:root <concept IRI>* ; cfy:select cfy:leaf\|cfy:any ; cfy:allowManual true ]`, repeatable |
| `sh:in` | optional | fixed list of allowed values (choice field): IRIs (uri/concept fields; option labels from `rdfs:label` of the IRI in the shapes file, de + en; options may be defined in the profile's own namespace, e.g. `kurshape:A8ABBA-vor-eingriff`) or literals (text/number/date fields, shown as is). The form shows ≤ 5 options as a radio group, more as a select (rendering rule, WP-069) |
| `dash:editor` | optional | widget when the default for the value kind is not enough: `dash:TextAreaEditor`, `dash:DatePickerEditor`, `dash:EnumSelectEditor`, `dash:AutoCompleteEditor`, `dash:DetailsEditor`, `dash:BooleanSelectEditor` (with `xsd:boolean`: yes / no / not stated; nothing is stored until one is picked) |

Not used (reported and ignored): `sh:or`/`sh:and`/`sh:xone`, sequence paths, SPARQL constraints. `sh:message` is ignored;
the app produces its own i18n messages. Sections (named node shapes) may nest up to a safety cap of 10 levels (ADR-0022); intermediate steps do not count; cycles must use a reference.
Alternatives in the mapping CSV become separate optional fields (alternative paths; class alternatives as qualified steps). Text given for a text_or_uri field whose range is an
entity is exported in CRM style (`P1_is_identified_by [ a crm:E41_Appellation ; crm:P190_has_symbolic_content "…" ]`, WP-025).

## § Changes needed in the current seeds
Delete this section once the seeds are regenerated.

**`conservationthesaurus.ttl`** — fits already, one fix:
1. `rdfs:seeAlso` has 19 string literals that are literature citations, not links; move them to `dcterms:source`
   (where the other citations already are). Keep `rdfs:seeAlso` only for real IRIs.

**`kur-ontologie.ttl`, `kur-shapes.ttl`** — generated by `fixtures/build/build.py` (2026-11-09) and follow this document. Open points of the
generated profile (WP-016 preparation): vocabulary
bindings exist for 4 fields (`fixtures/build/kur-bindings.csv`); units are QUDT IRIs; `Datum` fields are `xsd:date`.
