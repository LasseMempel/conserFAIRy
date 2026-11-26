"""WP-015: ontology import — mapping, strictness, parser security, modes (incl. reused rules), imports, API, seed."""

import json
import time

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rdflib import Graph

from core.models import Membership, Project, Resource
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS, SUB_CLASS_OF
from core.services.errors import Conflict, Invalid
from core.services.graph import GraphService
from core.services.importers.ontology import OntologyImportService
from core.services.importers.owl import OwlMapper
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for

EX = "https://example.org/onto/"
RDFS_DOMAIN = "http://www.w3.org/2000/01/rdf-schema#domain"
CRM = "http://www.cidoc-crm.org/cidoc-crm/"
PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> . @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix crm: <http://www.cidoc-crm.org/cidoc-crm/> . @prefix ex: <https://example.org/onto/> .
"""
HEADER = """<https://example.org/onto> a owl:Ontology ; dcterms:title "Test ontology"@en ; owl:versionInfo "0.1" ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> ; owl:imports <http://www.cidoc-crm.org/cidoc-crm/> .
"""
GOOD = (
    HEADER
    + """
ex:Thing a owl:Class ; rdfs:label "Ding"@de, "thing"@en ; skos:definition "Etwas."@de ; rdfs:subClassOf crm:E1_CRM_Entity .
ex:Width a owl:Class ; rdfs:label "Breite"@de ; rdfs:subClassOf ex:Thing, crm:E54_Dimension, [ a owl:Restriction ;
    owl:onProperty ex:has ; owl:someValuesFrom ex:Thing ] ; owl:equivalentClass ex:Breadth .
ex:Breadth a owl:Class ; rdfs:label "breadth"@en .
ex:has a owl:ObjectProperty, owl:FunctionalProperty ; rdfs:label "hat"@de ; rdfs:domain ex:Thing ; rdfs:range ex:Width ;
    rdfs:subPropertyOf crm:P43_has_dimension .
ex:name a owl:DatatypeProperty ; rdfs:label "Name"@de ; rdfs:domain ex:Thing ; rdfs:range xsd:string .
ex:loose a owl:ObjectProperty ; rdfs:label "lose"@de .
ex:Old a owl:Class ; rdfs:label "Alt"@de ; owl:deprecated true ; dcterms:isReplacedBy ex:Thing ; ex:custom "x" .
"""
)


def ttl(body: str) -> bytes:
    return (PREFIXES + body).encode()


def mapped(body: str, release: bool = True):
    return OwlMapper(Graph().parse(data=ttl(body), format="turtle"), release=release).map()


def run(user, mode: str, body: str = GOOD, slug: str = "onto", **kwargs):
    kwargs.setdefault("addresses", "file" if mode == "continued" else None)
    return OntologyImportService(user).run(ttl(body), "o.ttl", slug, mode, **kwargs)


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Every test in this module runs with the network blocked; owl:imports is never fetched."""


# --- mapping --------------------------------------------------------------------------
class TestMapping:
    def test_elements_header_and_report(self):
        result = mapped(GOOD)
        items = {lid.removeprefix(EX): (type_iri, data) for type_iri, lid, data in result.items}
        assert {k: t for k, (t, _) in items.items()} == {
            "Thing": OWL_CLASS,
            "Width": OWL_CLASS,
            "Breadth": OWL_CLASS,
            "Old": OWL_CLASS,
            "has": OBJECT_PROPERTY,
            "name": DATATYPE_PROPERTY,
            "loose": OBJECT_PROPERTY,
        }
        assert items["Width"][1]["subClassOf"] == [{"uri": CRM + "E54_Dimension"}, {"ref": EX + "Thing"}]
        assert items["has"][1]["domain"] == [{"ref": EX + "Thing"}] and items["has"][1]["range"] == [
            {"ref": EX + "Width"}
        ]
        assert items["name"][1]["range"] == [{"uri": "http://www.w3.org/2001/XMLSchema#string"}]
        assert items["Thing"][1]["definition"] == {"de": "Etwas."}
        assert result.header == {
            "title": {"en": "Test ontology"},
            "license": "https://creativecommons.org/licenses/by/4.0/",
        }
        assert result.deprecations == {EX + "Old": {"ref": EX + "Thing"}} and result.version == "0.1"
        assert result.imports == [CRM] and result.detected_namespace == EX
        report = result.report
        assert (report["classes"], report["object_properties"], report["datatype_properties"]) == (4, 2, 1)
        assert items["Width"][1]["equivalentClass"] == [{"ref": EX + "Breadth"}]
        assert report["ignored_axioms"] == {"owl:Restriction": 1, "owl:FunctionalProperty": 1}
        assert report["properties_without_domain"] == [EX + "loose"] == report["properties_without_range"]
        assert (report["union_domains"], report["union_ranges"]) == (0, 0)
        assert CRM + "E54_Dimension" in report["external_terms"] and report["unknown_predicates"] == {EX + "custom": 1}

    def test_union_domain_and_range_become_lists(self):
        result = mapped(
            GOOD
            + """ex:u a owl:ObjectProperty ; rdfs:domain [ a owl:Class ; owl:unionOf (ex:Thing ex:Width) ] ;
            rdfs:range [ owl:unionOf (ex:Breadth crm:E55_Type) ] ."""
        )
        data = {lid: d for _, lid, d in result.items}[EX + "u"]
        assert data["domain"] == [{"ref": EX + "Thing"}, {"ref": EX + "Width"}]
        assert data["range"] == [{"ref": EX + "Breadth"}, {"uri": CRM + "E55_Type"}]
        assert (result.report["union_domains"], result.report["union_ranges"]) == (1, 1)
        assert result.report["ignored_axioms"] == {"owl:Restriction": 1, "owl:FunctionalProperty": 1}

    @pytest.mark.parametrize(
        "expression,ignored",
        [
            ("[ a owl:Restriction ; owl:onProperty ex:has ; owl:someValuesFrom ex:Thing ]", "owl:Restriction"),
            ("[ a owl:Class ; owl:intersectionOf (ex:Thing ex:Width) ]", "owl:Class"),
            ("[ owl:unionOf (ex:Thing [ owl:unionOf (ex:Width ex:Breadth) ]) ]", "anonymous class expression"),
            ('[ owl:unionOf ("Thing" "Width") ]', "anonymous class expression"),
            ("[ owl:unionOf (ex:Thing ex:Width) ; owl:complementOf ex:Breadth ]", "anonymous class expression"),
            ("[ owl:unionOf () ]", "anonymous class expression"),
        ],
    )
    def test_other_class_expressions_stay_ignored_axioms(self, expression, ignored):
        result = mapped(GOOD + f"ex:u a owl:ObjectProperty ; rdfs:domain {expression} .")
        assert "domain" not in {lid: d for _, lid, d in result.items}[EX + "u"]
        assert result.report["ignored_axioms"][ignored] >= 1 and result.report["union_domains"] == 0

    def test_a_plain_domain_is_a_one_entry_list(self):
        data = {lid: d for _, lid, d in mapped(GOOD).items}[EX + "name"]
        assert data["domain"] == [{"ref": EX + "Thing"}]

    def test_a_union_longer_than_the_cap_is_refused(self):
        members = " ".join(f"ex:C{i}" for i in range(51))
        with pytest.raises(Invalid) as exc:
            mapped(GOOD + f"ex:u a owl:ObjectProperty ; rdfs:range [ owl:unionOf ({members}) ] .")
        assert [i.code for i in exc.value.items] == ["owl.union_too_long"]

    def test_inverse_and_equivalents_between_named_elements_are_kept(self):
        """WP-133: CRM states both directions (`P1i owl:inverseOf P1` and back); both are kept, external targets as `{uri}`."""
        result = mapped(
            GOOD
            + """ex:P1 a owl:ObjectProperty ; owl:inverseOf ex:P1i ; owl:equivalentProperty ex:has, crm:P43_has_dimension .
            ex:P1i a owl:ObjectProperty ; owl:inverseOf ex:P1 . ex:out a owl:ObjectProperty ; owl:inverseOf crm:P2i_is_type_of ."""
        )
        data = {lid.removeprefix(EX): d for _, lid, d in result.items}
        assert data["P1i"]["inverseOf"] == {"ref": EX + "P1"} and data["P1"]["inverseOf"] == {"ref": EX + "P1i"}
        assert data["P1"]["equivalentProperty"] == [{"uri": CRM + "P43_has_dimension"}, {"ref": EX + "has"}]
        assert data["out"]["inverseOf"] == {"uri": CRM + "P2i_is_type_of"}
        assert CRM + "P2i_is_type_of" in result.report["external_terms"]
        assert not {"owl:inverseOf", "owl:equivalentClass", "owl:equivalentProperty"} & set(
            result.report["ignored_axioms"]
        )

    def test_a_blank_node_equivalence_stays_an_ignored_axiom(self):
        result = mapped(
            GOOD
            + """ex:U a owl:Class ; owl:equivalentClass [ owl:unionOf (ex:Thing ex:Width) ], ex:Thing .
            ex:p a owl:ObjectProperty ; owl:inverseOf [ owl:inverseOf ex:has ] ."""
        )
        data = {lid.removeprefix(EX): d for _, lid, d in result.items}
        assert data["U"]["equivalentClass"] == [{"ref": EX + "Thing"}] and "inverseOf" not in data["p"]
        assert result.report["ignored_axioms"]["anonymous class expression"] == 2

    @pytest.mark.parametrize(
        "body,code",
        [
            ("ex:x a owl:ObjectProperty ; owl:inverseOf ex:Thing .", "owl.inverse_not_property"),
            (
                "ex:i a owl:NamedIndividual, ex:Thing . ex:x a owl:ObjectProperty ; owl:inverseOf ex:i .",
                "owl.inverse_not_property",
            ),
            ("ex:x a owl:ObjectProperty ; owl:inverseOf ex:has, ex:loose .", "owl.inverse_several"),
            ('ex:x a owl:ObjectProperty ; owl:inverseOf "has" .', "import.literal_not_iri"),
        ],
    )
    def test_an_inverse_must_be_one_property(self, body, code):
        with pytest.raises(Invalid) as exc:
            mapped(GOOD + body)
        assert [i.code for i in exc.value.items] == [code]

    def test_rdfs_terms(self):
        result = mapped(
            HEADER
            + """ex:A a rdfs:Class ; rdfs:label "A"@en .
            ex:p a rdf:Property ; rdfs:range rdfs:Literal . ex:q a rdf:Property ; rdfs:range ex:A ."""
        )
        types = {lid.removeprefix(EX): t for t, lid, _ in result.items}
        assert types == {"A": OWL_CLASS, "p": DATATYPE_PROPERTY, "q": OBJECT_PROPERTY}
        assert result.report["rdfs_terms"] == 3

    def test_title_falls_back_to_rdfs_label(self):
        body = GOOD.replace('dcterms:title "Test ontology"@en', 'rdfs:label "Label title"@en')
        assert mapped(body).header["title"] == {"en": "Label title"}

    def test_invalid_version_only_matters_with_a_base_release(self):
        body = GOOD.replace('"0.1"', '"version 2"')
        with pytest.raises(Invalid, match="rejected"):
            mapped(body)
        assert mapped(body, release=False).version == "version 2"


class TestFallbacks:
    """WP-120 (ADR-0029 § 1): title, version from the version IRI, shortened texts; nothing else is loosened."""

    BARE = """<https://example.org/onto/> a owl:Ontology ; owl:versionInfo "Draft (May 2026) of the test ontology" ;
        owl:versionIRI <https://example.org/onto/2.0/> .
    ex:A a owl:Class ; rdfs:label "A"@en .
    """

    def test_title_falls_back_to_the_short_name(self):
        assert mapped(self.BARE).header["title"] == {"und": "onto"}

    def test_a_prose_version_gives_way_to_the_version_iri(self):
        result = mapped(self.BARE)
        assert (result.version, result.version_iri, result.report["version_source"]) == (
            "2.0",
            EX + "2.0/",
            "versionIRI",
        )
        assert result.header["versionInfo"] == "Draft (May 2026) of the test ontology"
        assert (mapped(GOOD).report["version_source"], "versionInfo" not in mapped(GOOD).header) == (
            "versionInfo",
            True,
        )

    @pytest.mark.parametrize("version_iri", ["", "owl:versionIRI <https://example.org/onto/latest%20draft/> ;"])
    def test_a_prose_version_without_a_usable_version_iri_is_refused(self, version_iri):
        body = self.BARE.replace(
            "owl:versionIRI <https://example.org/onto/2.0/> .", version_iri + ' rdfs:comment "x" .'
        )
        with pytest.raises(Invalid) as exc:
            mapped(body)
        assert [e.code for e in exc.value.items] == ["import.version_invalid"]

    def test_an_overlong_comment_is_shortened_at_a_paragraph_end(self):
        first, rest = "First paragraph. " * 50, "More text here. " * 700
        body = HEADER + f'ex:A a owl:Class ; rdfs:label "A"@en ; rdfs:comment """{first}\n\n{rest}"""@en .'
        result = mapped(body)
        comment = result.items[0][2]["comment"]["en"][0]
        assert comment == first.rstrip() + " …"
        assert (result.report["shortened_texts"], result.report["shortened_texts_total"]) == ([EX + "A"], 1)

    def test_without_a_paragraph_end_the_cut_is_at_a_sentence_end(self):
        body = HEADER + f'ex:A a owl:Class ; rdfs:label "A"@en ; skos:definition "{"One sentence. " * 900}"@en .'
        definition = mapped(body).items[0][2]["definition"]["en"]
        assert definition.endswith(". …") and len(definition) <= 2_002

    def test_other_overlong_texts_and_unclean_shortened_texts_are_still_refused(self, db):
        long_description = HEADER.replace(" .\n", f' ; dcterms:description "{"y" * 10_001}"@en .\n', 1)
        with pytest.raises(Invalid) as exc:
            mapped(long_description + 'ex:A a owl:Class ; rdfs:label "A"@en .')
        assert [e.code for e in exc.value.items] == ["validation.string_too_long"]
        with pytest.raises(Invalid) as exc:  # the shortened text is cleaned like any literal
            run(
                None,
                "frozen",
                HEADER + f'ex:A a owl:Class ; rdfs:label "A"@en ; rdfs:comment "\u202e{"z " * 6_000}"@en .',
                dry_run=True,
            )
        assert [e.code for e in exc.value.items] == ["text.invisible_characters"]


class TestStrictness:
    @pytest.mark.parametrize(
        "body,needle",
        [
            ("ex:x a owl:Class, owl:ObjectProperty .", "class and as a property"),
            ("ex:x a owl:ObjectProperty, owl:DatatypeProperty .", "object and as a datatype"),
            ("ex:x a owl:ObjectProperty ; rdfs:domain ex:Thing, ex:Width .", "more than one value"),
            (
                "ex:x a owl:ObjectProperty ; rdfs:range ex:Thing, [ owl:unionOf (ex:Width ex:Breadth) ] .",
                "more than one value",
            ),
            ('ex:x a owl:ObjectProperty ; rdfs:domain "Thing" .', "an IRI is required"),
            ('ex:x a owl:Class ; rdfs:label "a"@de, "b"@de .', "more than one value in language 'de'"),
            ('ex:x a owl:Class ; rdfs:subClassOf "Thing" .', "an IRI is required"),
            ("ex:x a owl:Class ; rdfs:label <https://example.org/l> .", "a literal is required"),
        ],
    )
    def test_invalid_content_rejects_the_file(self, body, needle):
        with pytest.raises(Invalid) as exc:
            mapped(GOOD + body)
        assert any(needle in e for e in exc.value.errors), exc.value.errors

    def test_one_ontology_is_required(self):
        with pytest.raises(Invalid, match="no owl:Ontology"):
            mapped("ex:A a owl:Class .")
        with pytest.raises(Invalid, match="more than one"):
            mapped(GOOD + "<https://example.org/other> a owl:Ontology .")

    def test_subclass_cycle_is_rejected_on_store(self, db):
        with pytest.raises(Invalid) as exc:
            run(None, "frozen", GOOD + "ex:Thing rdfs:subClassOf ex:Width .", dry_run=True)
        assert any("cycle" in e for e in exc.value.errors)


# --- parser security (shared RdfReader, ADR-0018) -------------------------------------------
@pytest.mark.django_db
class TestParserSecurity:
    def test_json_ld_remote_context_is_rejected(self):
        document = json.dumps({"@context": "https://example.org/ctx.jsonld", "@id": EX, "@type": "owl:Ontology"})
        with pytest.raises(Invalid, match="Remote JSON-LD contexts"):
            OntologyImportService().run(document.encode(), "o.jsonld", "onto", "frozen")

    def test_rdf_xml_entity_bomb_fails_fast(self):
        entities = '<!ENTITY a0 "lol">' + "".join(f'<!ENTITY a{i} "{f"&a{i - 1};" * 10}">' for i in range(1, 9))
        xml = f"""<?xml version="1.0"?><!DOCTYPE rdf:RDF [{entities}]>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:owl="http://www.w3.org/2002/07/owl#">
<owl:Ontology rdf:about="{EX}"><owl:versionInfo>&a8;</owl:versionInfo></owl:Ontology></rdf:RDF>""".encode()
        start = time.perf_counter()
        with pytest.raises(Invalid):
            OntologyImportService().run(xml, "o.owl", "onto", "frozen")
        assert time.perf_counter() - start < 2

    def test_owl_imports_are_never_fetched(self):
        _, report = OntologyImportService().run(ttl(GOOD), "o.ttl", "onto", "frozen", dry_run=True)
        assert report["imports"] == [{"iri": CRM, "status": "unresolved"}]  # no_network asserts nothing was fetched


# --- modes ----------------------------------------------------------------------------------------
class TestModes:
    def test_frozen(self, world):
        users, _ = world
        project, report = run(users["other"], "frozen")
        assert (project.kind, project.origin, project.uri, project.namespace) == (
            "ontology",
            "frozen",
            "https://example.org/onto",
            None,
        )
        assert project.releases.get().version == "0.1" and {**project.import_report, "warnings": []} == report
        assert project.title == {"en": "Test ontology"} and project.languages == ["de", "en"]
        with pytest.raises(Conflict, match="read-only"):
            ResourceService(project).update(EX + "Thing", {})

    def test_continued(self, world):
        users, _ = world
        project, _ = run(users["other"], "continued")
        assert project.namespace == EX and project.releases.count() == 1
        service = ResourceService(project)
        own = service.create("owl:Class", None, {"label": {"de": "Neu"}, "subClassOf": [{"ref": EX + "Thing"}]})
        assert len(own.local_id) == 6
        with pytest.raises(Conflict, match="release"):
            service.delete(EX + "Breadth")
        assert Resource.objects.get(project=project, local_id=EX + "Old").status == "deprecated"

    def test_a_two_class_domain_links_both_classes(self, world):
        users, _ = world
        union = "ex:u a owl:ObjectProperty ; rdfs:domain [ owl:unionOf (ex:Thing ex:Width) ] ; rdfs:range ex:Breadth ."
        project, _ = run(users["other"], "continued", GOOD + union)
        prop = project.resources.get(local_id=EX + "u")
        targets = sorted(link.target.local_id for link in prop.links_out.filter(property=RDFS_DOMAIN))
        assert targets == [EX + "Thing", EX + "Width"]
        for cls in ("Thing", "Width"):
            assert prop in GraphService.referrers(project.resources.get(local_id=EX + cls))

    def test_reused(self, world, settings):
        users, _ = world
        project, report = run(users["other"], "reused", slug="my-onto")
        assert project.uri is None and project.namespace is None and project.releases.count() == 0
        assert project.provenance[0]["source_uri"] == "https://example.org/onto" and report["mode"] == "reused"
        assert Resource.objects.filter(project=project, local_id=EX + "Thing").exists()  # URIs unchanged
        service = ResourceService(project)
        with pytest.raises(Conflict, match="read-only"):
            service.update(EX + "Breadth", {"label": {"en": "changed"}})
        with pytest.raises(Conflict, match="never deprecated"):
            service.deprecate(EX + "Breadth")
        own = service.create("owl:Class", None, {"label": {"de": "Eigen"}, "subClassOf": [{"ref": EX + "Breadth"}]})
        service.update(own.local_id, {"label": {"de": "Eigene Klasse"}})  # own elements stay editable
        ReleaseService().create(project, "1")
        service.delete(EX + "Old")  # removable also after a release
        assert not Resource.objects.filter(project=project, local_id=EX + "Old").exists()

    def test_continued_entries_outside_the_namespace_are_foreign(self, world):
        """ADR-0032 Consequences (WP-206): a copy of `foaf:Person` in a continued file is read-only; the kept own URIs are not."""
        users, _ = world
        person = "http://xmlns.com/foaf/0.1/Person"
        body = GOOD + f'<{person}> a owl:Class ; rdfs:label "Person"@en .'
        project, _ = run(users["other"], "continued", body, namespace=EX)  # two namespaces: the importer asks which
        service = ResourceService(project)
        service.update(EX + "Thing", {"label": {"en": "still mine"}})
        with pytest.raises(Conflict) as exc:
            service.update(person, {"label": {"en": "changed"}})
        assert exc.value.code == "resource.reused_read_only"

    def test_reused_with_own_namespace(self, world):
        users, _ = world
        project, _ = run(users["other"], "reused", namespace="https://own.org/o/")
        assert project.namespace == "https://own.org/o/" and project.uri is None

    def test_reused_refused_when_its_own_namespace_contains_the_elements(self, world):
        """Q179: `https://example.org/` contains the reused `ex:` elements, which would then count as own and be editable."""
        users, _ = world
        with pytest.raises(Invalid) as exc:
            run(users["other"], "reused", namespace="https://example.org/")
        assert exc.value.code == "reuse.inside_namespace" and exc.value.field == "namespace"
        assert EX + "Thing" in exc.value.errors and not Project.objects.filter(slug="onto").exists()

    def test_imports_resolve_to_visible_ontology_projects(self, world):
        users, _ = world
        crm = Project.objects.create(
            slug="crm", kind="ontology", origin="frozen", uri=CRM.rstrip("/"), title={"en": "CRM"}, visibility="private"
        )
        Membership.objects.create(project=crm, user=users["owner"], role="owner")
        base = ReleaseService().create_base(crm, "7.1")
        _, hidden = run(users["other"], "frozen", dry_run=True)
        assert hidden["imports"][0]["status"] == "unresolved"  # a private project of others is not revealed
        project, report = run(users["owner"], "frozen")
        assert report["imports"] == [{"iri": CRM, "status": "resolved", "project": "crm", "version": "7.1"}]
        assert list(project.imports.all()) == [base]  # a release, not the project (ADR-0025 B3)

    def test_a_version_iri_of_a_missing_version_is_not_guessed(self, world):
        """Q110: a version that is not here stays unresolved; only a stand-in named by the seed (`instead`) links another one."""
        users, _ = world
        crm = Project.objects.create(
            slug="crm", kind="ontology", origin="frozen", uri=CRM, title={"en": "CRM"}, visibility="private"
        )
        Membership.objects.create(project=crm, user=users["owner"], role="owner")
        base = ReleaseService().create_base(crm, "7.1.3", CRM + "7.1.3/")
        body = GOOD.replace("owl:imports <http://www.cidoc-crm.org/cidoc-crm/>", f"owl:imports <{CRM}7.1.2/>")
        project, report = run(users["owner"], "frozen", body)
        assert report["imports"] == [{"iri": CRM + "7.1.2/", "status": "unresolved"}]
        assert list(project.imports.all()) == []
        hidden = OntologyImportService(users["other"]).link_imports(project, [CRM + "7.1.2/"], {CRM + "7.1.2/": CRM})
        assert hidden == []  # only among visible projects
        assert OntologyImportService(users["owner"]).link_imports(project, [CRM + "7.1.2/"], {CRM + "7.1.2/": CRM}) == [
            base
        ]
        project.refresh_from_db()
        assert project.import_report["imports"] == [
            {"iri": CRM + "7.1.2/", "status": "other_version", "project": "crm", "version": "7.1.3"}
        ]

    def test_link_imports_adds_only_missing_releases(self, world):
        users, _ = world
        project, report = run(users["owner"], "frozen")
        assert report["imports"][0]["status"] == "unresolved"
        crm = Project.objects.create(
            slug="crm", kind="ontology", origin="frozen", uri=CRM, title={"en": "CRM"}, visibility="public"
        )
        base = ReleaseService().create_base(crm, "7.1.3")
        service = OntologyImportService(users["owner"])
        assert service.link_imports(project, [CRM]) == [base]
        assert service.link_imports(project, [CRM]) == []  # already there
        project.refresh_from_db()
        assert project.import_report["imports"] == [
            {"iri": CRM, "status": "resolved", "project": "crm", "version": "7.1.3"}
        ]


# --- API ------------------------------------------------------------------------------------------
URL = "/api/projects/import/ontology"


def upload(client, body: str = GOOD, **fields):
    data = {"slug": "api-onto", "mode": "frozen", **fields, "file": SimpleUploadedFile("o.ttl", ttl(body))}
    return client.post(URL, data)


class TestApi:
    def test_anonymous_is_denied(self, world):
        users, _ = world
        assert upload(client_for("anonymous", users)).status_code == 401

    def test_logged_in_user_imports_and_becomes_owner(self, world):
        users, _ = world
        response = upload(client_for("other", users), mode="reused")
        assert response.status_code == 201, response.content
        body = response.json()
        assert body["project"]["role"] == "owner" and body["project"]["kind"] == "ontology"
        assert body["project"]["effective_uri"].endswith("/api-onto") and body["report"]["classes"] == 4

    def test_dry_run_and_invalid_form(self, world):
        users, _ = world
        client = client_for("other", users)
        assert upload(client, dry_run="true").json()["project"] is None
        assert upload(client, mode="native").status_code == 422
        assert upload(client, body="ex:A a owl:Class .").status_code == 422

    def test_reused_element_rules_over_http(self, world):
        users, _ = world
        client = client_for("other", users)
        assert upload(client, mode="reused").status_code == 201
        item = f"/api/projects/api-onto/resources/item?local_id={EX}loose"  # Breadth is "same as" of Width (WP-133)
        read_at = client.get(item).json()["updated_at"]
        assert call(client, "put", item, {"data": {"label": {"en": "x"}}, "updated_at": read_at}).status_code == 409
        assert call(client, "post", "/api/projects/api-onto/releases", {"version": "1"}).status_code == 201
        assert call(client, "delete", item).status_code == 204
        assert call(client_for("viewer", users), "delete", item).status_code == 404  # private project of others

    def test_the_fallbacks_apply_to_uploads(self, world):
        users, _ = world
        response = upload(client_for("other", users), body=TestFallbacks.BARE, dry_run="true")
        assert response.status_code == 200, response.content
        report = response.json()["report"]
        assert (report["version"], report["version_source"], report["version_iri"]) == (
            "2.0",
            "versionIRI",
            EX + "2.0/",
        )

    def test_a_single_domain_reference_is_refused(self, world):
        users, _ = world
        client = client_for("other", users)
        assert upload(client, mode="continued", addresses="file").status_code == 201
        url = "/api/projects/api-onto/resources"
        single = {"type": "owl:ObjectProperty", "data": {"label": {"en": "p"}, "domain": {"ref": EX + "Thing"}}}
        assert call(client, "post", url, single).status_code == 422
        listed = {
            "type": "owl:ObjectProperty",
            "data": {"label": {"en": "p"}, "domain": [{"ref": EX + "Thing"}, {"ref": EX + "Width"}]},
        }
        assert call(client, "post", url, listed).status_code == 201


def test_seed_command_imports_the_kur_ontology(db):
    """Acceptance: all classes and properties, unresolved CRM imports, kur:Breite → crm:E54_Dimension over subClassOf."""
    from django.core.management import call_command

    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")
    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")  # idempotent
    project = Project.objects.get(slug="kur")
    assert (project.origin, project.visibility, project.releases.get().version) == ("frozen", "public", "0.2-entwurf")
    report = project.import_report
    assert (report["classes"], report["object_properties"] + report["datatype_properties"]) == (
        34,
        90,
    )  # kur:Person, kur:Einrichtung since WP-161; kur:Herstellung, kur:Eingang and the relation properties since WP-182
    assert {i["status"] for i in report["imports"]} == {"unresolved"} and len(report["imports"]) == 2
    breite = project.resources.get(local_id="https://www.w3id.org/conservation/terms/ontology/Breite")
    assert GraphService(SUB_CLASS_OF).ancestors(breite, external=True) == [CRM + "E54_Dimension"]
