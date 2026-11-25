"""WP-215 tests: the KuR profile compiled to LinkML, its generated JSON Schema, SHACL and context against today's, the WP-076
cases, and the SKOS/OWL entries; network blocked (ADR-0018). Skipped unless the spike group is installed:
`uv run --group spike pytest -q spikes/linkml`. Spike code: removed with `spikes/linkml/` when Q168 is decided."""

import json
from pathlib import Path

import pytest

pytest.importorskip("linkml", reason="spike dependency group: uv run --group spike")

import yaml  # noqa: E402
from django.core.management import call_command  # noqa: E402
from rdflib import URIRef  # noqa: E402
from rdflib.namespace import SH  # noqa: E402

from core.models import Project  # noqa: E402
from core.services.exporters.ontology import OntologyExport  # noqa: E402
from core.services.exporters.resources import ProjectContent  # noqa: E402
from core.services.exporters.vocabulary import VocabularyExport  # noqa: E402
from spikes.jsonld.compare import RecordFormats  # noqa: E402
from spikes.linkml.cases import EX, INVERSE_LITERAL, content, run_all  # noqa: E402
from spikes.linkml.compare import LinkmlProfile, kur_prefixes  # noqa: E402
from spikes.linkml.generate import Artefacts, ForeignImport  # noqa: E402
from spikes.linkml.resources import RegistryToLinkml, compare_entries  # noqa: E402
from spikes.linkml.schema import ProfileToLinkml  # noqa: E402

HANDWRITTEN = Path(__file__).parent / "handwritten" / "probennahme.yaml"


@pytest.fixture(autouse=True)
def _offline(no_network):
    return no_network


@pytest.fixture
def kur(db):
    call_command("seed_demo")
    formats = RecordFormats(Project.objects.get(slug="kur-example"))
    return LinkmlProfile(formats, kur_prefixes(formats))


def test_kur_profile_compiles_but_its_artefacts_disagree_with_today(kur):
    gaps = kur.converters["rdf"].gaps
    assert gaps["inverse step (written forward)"] == 10 and gaps["vocabulary binding (annotation only)"] == 4
    linkml, today = kur.structure()
    assert (linkml.ok, today.ok, today.total) == (13, 26, 26)  # every failure: `P4_has_time-span` renamed `_span`
    with_hyphen = sum("P4_has_time-span" in json.dumps(data) for _, data, _ in kur.formats.rows())
    assert with_hyphen == linkml.total - linkml.ok
    results, today_results = kur.shapes(closed=False)
    assert today_results == 15 and results.total > 100
    assert results.reasons["ClassConstraintComponent gemessenesMass"]  # qualified steps: no sh:qualifiedValueShape
    expanded = kur.context()
    assert expanded.ok == 0 and expanded.reasons["missing type"]  # step classes are not in the data


def test_wp076_cases_and_q167():
    outcomes = run_all()
    dirty_year = outcomes["gYear"][1]
    assert dirty_year.today == ["value.format"] and dirty_year.linkml == [] and dirty_year.shacl
    blank = outcomes["empty value"][0]
    assert blank.today == ["field.missing"] and blank.linkml == []  # `required` only asks for the key
    assert all(o.linkml for o in outcomes["number options"])  # enums are strings: no number is ever valid
    assert outcomes["number options"][0].today == []
    with_parts, without_value = outcomes["value with parts (Q167)"]
    assert (with_parts.linkml, with_parts.shacl) == ([], [])  # the in-between class puts the datatype on rdf:value
    assert without_value.linkml and without_value.shacl == ["MinCountConstraintComponent"]


def test_inverse_literal_is_written_forward_without_complaint():
    converter = ProfileToLinkml(content(INVERSE_LITERAL), EX + "profile/", "rdf")
    shapes = Artefacts(converter.build()).shacl(closed=False)
    assert converter.gaps["inverse step (written forward)"] == 1
    assert (None, SH.path, URIRef(EX + "made")) in shapes and not list(shapes.objects(None, SH.inversePath))


def test_handwritten_form_generates_offline_and_imports_stay_local():
    artefacts = Artefacts(yaml.safe_load(HANDWRITTEN.read_text("utf-8")))
    context = artefacts.context()
    assert context["zeitraum"]["@id"] == "crm:P4_has_time-span"
    assert artefacts.shacl(closed=False)
    hyphen = {**artefacts.schema, "classes": {"A": {"attributes": {"a-b": {"slot_uri": EX + "a-b"}}}}}
    assert list(Artefacts(hyphen).json_schema("A")["$defs"]["A"]["properties"]) == ["a_b"]
    with pytest.raises(ForeignImport):
        Artefacts({**artefacts.schema, "imports": ["linkml:types", "https://example.org/schema"]})


@pytest.mark.django_db
def test_entries_lose_their_language_maps():
    call_command("seed_demo")
    for slug, export in (("conservation-thesaurus", VocabularyExport), ("kur-data-model", OntologyExport)):
        content_ = ProjectContent.live(Project.objects.get(slug=slug))
        context = Artefacts(RegistryToLinkml(content_.namespace).build()).context()
        found = compare_entries(content_, export, context)
        assert found.shared < found.today and found.only_linkml["de"]  # a label map becomes a node with invented `…/de`
