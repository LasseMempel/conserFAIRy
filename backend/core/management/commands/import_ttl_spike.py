"""THROWAWAY spike for WP-011 (replaced by the real importer in WP-014).

Loads a SKOS Turtle file (or a synthetic tree) into a project, keeping original URIs as local_id.
Usage: manage.py import_ttl_spike <slug> <file.ttl>   |   manage.py import_ttl_spike <slug> --synthetic 50000
"""
import time

from django.core.management.base import BaseCommand, CommandError
from rdflib import RDF, Graph, Literal, Namespace, URIRef

from core.models import Project
from core.schemas.registry import registry
from core.schemas.skos import CONCEPT
from core.services.errors import Invalid
from core.services.resources import ResourceService

SKOS = Namespace("http://www.w3.org/2004/02/skos/core#")


def concepts_from_graph(graph: Graph, skipped: list[str]) -> list[tuple[str, str, dict]]:
    props = {p.iri: p for p in registry.properties(CONCEPT) if not p.derived}
    items = []
    for subject in set(graph.subjects(RDF.type, SKOS.Concept)):
        data: dict = {}
        for predicate, obj in graph.predicate_objects(subject):
            prop = props.get(str(predicate))
            if prop is None:
                continue
            if prop.kind == "uri" and isinstance(obj, Literal):
                skipped.append(f"{subject} {prop.name}: literal {str(obj)[:60]!r} is not a URI")
                continue
            if prop.kind == "ref":
                value = {"ref": str(obj)} if (obj, RDF.type, SKOS.Concept) in graph else {"uri": str(obj)}
            else:
                value = str(obj)
            if prop.lang and isinstance(obj, Literal):
                lang = obj.language or "und"
                if prop.multi:
                    data.setdefault(prop.name, {}).setdefault(lang, []).append(value)
                else:
                    data.setdefault(prop.name, {})[lang] = value
            elif prop.multi:
                data.setdefault(prop.name, []).append(value)
            else:
                data[prop.name] = value
        items.append((CONCEPT, str(subject), data))
    return items


def synthetic(count: int, fanout: int = 8) -> list[tuple[str, str, dict]]:
    base = "https://example.org/synthetic/"
    items = []
    for i in range(count):
        data = {"prefLabel": {"de": f"Begriff {i}", "en": f"concept {i}"}, "notation": f"S{i}"}
        if i:
            data["broader"] = {"ref": f"{base}{(i - 1) // fanout}"}
        items.append((CONCEPT, f"{base}{i}", data))
    return items


class Command(BaseCommand):
    help = "THROWAWAY (WP-011 spike): load SKOS Turtle or a synthetic tree into a project."

    def add_arguments(self, parser):
        parser.add_argument("slug")
        parser.add_argument("file", nargs="?")
        parser.add_argument("--synthetic", type=int, default=0)

    def handle(self, slug, file=None, **options):
        synthetic_count = options["synthetic"]
        project, _ = Project.objects.get_or_create(
            slug=slug, defaults={"kind": "vocabulary", "origin": "uploaded", "title": {"en": slug}, "visibility": "public"}
        )
        project.resources.all().delete()
        start = time.perf_counter()
        skipped: list[str] = []
        items = synthetic(synthetic_count) if synthetic_count else concepts_from_graph(Graph().parse(URIRef(file)), skipped)
        parsed = time.perf_counter()
        try:
            count = ResourceService(project).bulk_create(items)
        except Invalid as exc:
            raise CommandError(f"{exc.message}\n" + "\n".join(exc.errors)) from None
        done = time.perf_counter()
        self.stdout.write(f"{count} concepts: parse {parsed - start:.2f}s, store {done - parsed:.2f}s")
        if skipped:
            self.stdout.write(f"skipped {len(skipped)} values:\n" + "\n".join(skipped))
