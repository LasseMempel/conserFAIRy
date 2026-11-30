"""Shared test data for ontologies and profiles: a small ontology and SHACL profile (WP-016), the profile import helpers."""

from rdflib import Graph

from core.models import Profile, Project
from core.schemas.profiles import class_form, one_form
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.identifiers import UriBuilder
from core.services.importers.profile import ProfileImportService
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService

EX = "https://example.org/onto/"
CRM = "http://www.cidoc-crm.org/cidoc-crm/"
XSD = "http://www.w3.org/2001/XMLSchema#"
ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Onto"@en ; owl:versionInfo "1.0" .
ex:Doc a owl:Class . ex:Part a owl:Class . ex:Obj a owl:Class . ex:name a owl:DatatypeProperty .
"""
PREFIXES = """@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix cfy: <https://www.w3id.org/conserfairy/ns/profile#> .
@prefix dash: <http://datashapes.org/dash#> . @prefix dcterms: <http://purl.org/dc/terms/> . @prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix crm: <http://www.cidoc-crm.org/cidoc-crm/> . @prefix ex: <https://example.org/onto/> . @prefix s: <https://example.org/shapes/> .
"""
HEADER = """<https://example.org/shapes> a cfy:Profile ; dcterms:title "Test profile"@en ; owl:versionInfo "0.1" ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> ; cfy:ontology <https://example.org/onto> ; cfy:rootShape s:DocShape .
s:Admin a sh:PropertyGroup ; rdfs:label "Admin"@en ; sh:order 1 .
"""
GOOD = (
    HEADER
    + """
s:DocShape a sh:NodeShape ; sh:targetClass ex:Doc ;
    sh:property [ sh:path ex:name ; sh:name "Name"@en, "Name"@de ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ;
                  sh:severity sh:Violation ; cfy:obligation cfy:mandatory ; sh:order 10 ; sh:group s:Admin ; sh:description "Help"@en ] ;
    sh:property [ sh:path crm:P4_has_time-span ; sh:class crm:E52_Time-Span ; sh:maxCount 1 ; sh:node [
                  sh:property [ sh:path crm:P82_at_some_time_within ; sh:name "Date"@en ; sh:datatype xsd:date ; sh:maxCount 1 ;
                                cfy:obligation cfy:optional ; sh:order 20 ] ] ] ;
    sh:property [ sh:path [ sh:inversePath crm:P94_has_created ] ; sh:name "Creator"@en ; sh:nodeKind sh:BlankNodeOrIRI ;
                  cfy:obligation cfy:optional ; sh:order 30 ] ;
    sh:property [ sh:path crm:P70_documents ; sh:qualifiedValueShape [ sh:class ex:Part ; sh:node s:PartShape ] ;
                  sh:qualifiedMinCount 1 ; sh:qualifiedMaxCount 1 ; sh:name "Part"@en ; cfy:obligation cfy:mandatory ; sh:order 40 ] ;
    sh:property [ sh:path crm:P70_documents ; sh:qualifiedValueShape [ sh:class ex:Obj ] ; sh:qualifiedMinCount 0 ;
                  sh:name "Objects"@en ; cfy:obligation cfy:optional ; sh:order 50 ] .
<https://example.org/shapes> cfy:rootShape s:ObjShape .
s:ObjShape a sh:NodeShape ; sh:targetClass ex:Obj ; sh:order 1 .
s:PartShape a sh:NodeShape ; sh:targetClass ex:Part ;
    sh:property [ sh:path crm:P2_has_type ; sh:name "Type"@en ; sh:nodeKind sh:IRI ; cfy:obligation cfy:optional ; sh:order 60 ;
                  dash:editor dash:AutoCompleteEditor ;
                  cfy:binding [ cfy:scheme <https://example.org/voc/scheme> ; cfy:root <https://example.org/voc/a> ; cfy:select cfy:leaf ] ] ;
    sh:property [ sh:path crm:P91_has_unit ; sh:name "Unit"@en ; sh:nodeKind sh:IRI ; sh:in ( <http://qudt.org/vocab/unit/M> ) ;
                  dash:editor dash:EnumSelectEditor ; cfy:obligation cfy:optional ; sh:order 70 ] ;
    sh:property [ sh:path crm:P3_has_note ; sh:name "Note"@en ; sh:datatype xsd:string ; dash:editor dash:TextAreaEditor ;
                  cfy:obligation cfy:optional ; sh:order 80 ] .
"""
)


def ttl(body: str) -> bytes:
    return (PREFIXES + body).encode()


def import_profile(user, body: str = GOOD, slug: str = "prof", mode: str = "frozen", **kwargs):
    return ProfileImportService(user).run(ttl(body), "p.ttl", slug, mode, **kwargs)


def reimport(profile: Profile) -> dict:
    result = ShaclProfileMapper(Graph().parse(data=ShaclProfileWriter(profile).write(), format="turtle")).map()
    assert result.report["unsupported"] == [] and result.report["notes"] == {}
    return ProfileService.validate(result.extra["class_forms"])


def validated_form(fields: list, groups: list | None = None, cls: str = EX + "Doc") -> dict:
    """The canonical class form of `fields` (ProfileService.validate of a one-class-form profile)."""
    return class_form(ProfileService.validate(**one_form(cls, fields, groups)), cls)


def content(profile: Profile) -> dict:
    return {"class_forms": profile.class_forms}


def first_form(profile: Profile) -> dict:
    """The class form of the profile's first page (tests of one-page profiles)."""
    return profile.class_forms[0]


def set_fields(
    user, project: Project, fields: list, groups: list | None = None, revision: int | None = None
) -> Profile:
    """Replace fields and groups of the first page (ProfileService.update with the other class forms unchanged)."""
    profile = ProfileService.get(project)
    first = first_form(profile)
    forms = [{**f, "fields": fields, "groups": groups or []} if f is first else f for f in profile.class_forms]
    return ProfileService(user).update(project, forms, revision)


def platform_ontology(
    user, slug: str = "kur", visibility: str = "public", release: bool = True
) -> tuple[Project, list[str]]:
    """A conserFAIRy ontology with two minted classes; returns the project and the classes' URIs."""
    project = ProjectService(user).create(
        {"slug": slug, "kind": "ontology", "title": {"en": slug}, "visibility": visibility}
    )
    service = ResourceService(project, user)
    classes = [service.create("owl:Class", None, {"label": {"en": name}}) for name in ("A", "B")]
    if release:
        ReleaseService(user).create(project, "1")
    return project, [UriBuilder().resource_uri(c) for c in classes]


# Properties with domains and ranges (WP-094).
DOMAIN_ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Onto"@en ; owl:versionInfo "1.0" .
ex:Thing a owl:Class ; rdfs:label "Thing"@en .
ex:Doc a owl:Class ; rdfs:subClassOf ex:Thing . ex:Part a owl:Class ; rdfs:label "Part"@en . ex:Obj a owl:Class .
ex:name a owl:DatatypeProperty ; rdfs:label "Name"@en ; skos:definition "What it is called"@en ; rdfs:domain ex:Doc ;
    rdfs:range xsd:string .
ex:count a owl:DatatypeProperty ; rdfs:label "Count"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:integer .
ex:year a owl:DatatypeProperty ; rdfs:label "Year"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:gYear .
ex:page a owl:DatatypeProperty ; rdfs:label "Page"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:anyURI ; rdfs:comment "A web page"@en .
ex:flag a owl:DatatypeProperty ; rdfs:label "Flag"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:boolean .
ex:hasPart a owl:ObjectProperty ; rdfs:label "has part"@en ; rdfs:domain ex:Doc ; rdfs:range ex:Part .
ex:general a owl:DatatypeProperty ; rdfs:label "General"@en ; rdfs:domain ex:Thing .
ex:free a owl:DatatypeProperty ; rdfs:label "Free"@en .
ex:old a owl:DatatypeProperty ; rdfs:label "Old"@en ; rdfs:domain ex:Doc ; owl:deprecated true .
ex:partNote a owl:DatatypeProperty ; rdfs:label "Part note"@en ; rdfs:domain ex:Part .
ex:Sample a owl:Class . ex:SubSample a owl:Class ; rdfs:subClassOf ex:Sample .
ex:either a owl:ObjectProperty ; rdfs:label "Either"@en ; rdfs:domain [ owl:unionOf (ex:Obj ex:Sample) ] ;
    rdfs:range [ owl:unionOf (ex:Part ex:Thing) ] .
"""
# An ontology imported in `reused` mode by the audit and URI overlap tests.
REUSED = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix ex: <https://example.org/r/> .
<https://example.org/r> a owl:Ontology ; dcterms:title "R"@en ; owl:versionInfo "1.0" . ex:A a owl:Class . ex:B a owl:Class ."""
