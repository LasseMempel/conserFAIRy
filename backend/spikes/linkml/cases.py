"""WP-215 task 2 (spike): the WP-076 cases and Q167 through LinkML's own validator and through pyshacl with the generated shapes,
next to today's `RecordValidator`. Each case is a one-class-form profile, so no database is needed."""

from dataclasses import dataclass

from linkml.validator import validate as linkml_validate
from pyshacl import validate as shacl_validate
from rdflib import RDF
from rdflib.namespace import SH, XSD

from core.schemas.profiles import ProfileField
from core.services.errors import Invalid
from core.services.exporters.output import RdfOutput
from core.services.exporters.records import RecordRdfWriter
from core.services.profile_tree import ProfileTree
from core.services.record_validation import RecordValidator
from spikes.linkml.generate import Artefacts
from spikes.linkml.schema import ProfileToLinkml

EX = "https://example.org/"
THING = EX + "Thing"


def field(path: list[dict], kind: str, **extra) -> dict:
    widget = {"number": "number", "date": "date", "entity": "details", "concept": "picker"}.get(kind, "text")
    return {"path": path, "value_kind": kind, "widget": extra.pop("widget", widget), "obligation": "optional", **extra}


def step(local: str, **extra) -> dict:
    return {"property": EX + local, **extra}


DIMENSION = [step("dim", **{"class": EX + "Dimension"})]
CASES = {  # name → (fields, records)
    "gYear": (
        [field([step("year")], "date", datatype=str(XSD.gYear))],
        [{"year": "1999"}, {"year": "1999-05"}],
    ),
    "empty value": (
        [field([step("title")], "text", obligation="mandatory", datatype=str(XSD.string))],
        [{"title": ""}, {}, {"title": "Bowl"}],
    ),
    "number options": (
        [field([step("n")], "number", widget="select", options=[{"value": "1"}, {"value": "2.5"}])],
        [{"n": 1.0}, {"n": 2.5}, {"n": 3}],
    ),
    "value with parts (Q167)": (
        [
            field(DIMENSION, "number", obligation="mandatory", datatype=str(XSD.decimal)),
            field([*DIMENSION, step("unit")], "uri"),
        ],
        [{"dim": {"@value": 3.5, "unit": EX + "cm"}}, {"dim": {"unit": EX + "cm"}}],
    ),
}
INVERSE_LITERAL = [field([step("made", inverse=True)], "text")]  # refused by `ProfileField` (profile.inverse_literal)


@dataclass
class Outcome:
    record: dict
    today: list[str]  # issue codes of `RecordValidator`, or ["structure"]
    linkml: list[str]  # LinkML validator messages (JSON Schema plugin)
    shacl: list[str]  # pyshacl with the generated shapes on today's RDF: constraint components


def content(fields: list[dict]) -> dict:
    return {"class_forms": [{"class": THING, "fields": fields, "groups": []}], "default_class": THING}


def offline_writer(fields: list[dict]) -> RecordRdfWriter:
    """`RecordRdfWriter` without a project or release (only the attributes `add` reads)."""
    writer = RecordRdfWriter.__new__(RecordRdfWriter)
    writer.trees, writer.namespace, writer.ranges = {THING: ProfileTree(fields)}, EX + "record/", {}
    writer.output = RdfOutput("crm", "xsd", record=writer.namespace)
    writer.graph, writer.origins, writer.records = writer.output.graph, {}, {}
    return writer


class CaseRun:
    def __init__(self, fields: list[dict]):
        self.fields = [ProfileField(**f).model_dump(mode="json", by_alias=True, exclude_none=True) for f in fields]
        fields = self.fields  # as stored: default datatype, canonical number options
        self.json = ProfileToLinkml(content(fields), EX + "profile/", "json").build()
        self.rdf = Artefacts(ProfileToLinkml(content(fields), EX + "profile/", "rdf").build())
        self.shapes = self.rdf.shacl(closed=False)

    def run(self, record: dict) -> Outcome:
        try:
            today = [i["code"] for i in RecordValidator(self.fields).check(record)]
        except Invalid:
            today = ["structure"]
        report = linkml_validate(record, self.json, "Thing")
        writer = offline_writer(self.fields)
        writer.add("r1", record, THING)
        _, results, _ = shacl_validate(writer.graph, shacl_graph=self.shapes, inference="none")
        components = sorted(
            str(results.value(r, SH.sourceConstraintComponent)).rsplit("#", 1)[-1]
            for r in results.subjects(RDF.type, SH.ValidationResult)
        )
        return Outcome(record, today, [r.message[:80] for r in report.results], components)


def run_all() -> dict[str, list[Outcome]]:
    return {name: [CaseRun(fields).run(r) for r in records] for name, (fields, records) in CASES.items()}
