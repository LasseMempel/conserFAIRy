"""A vocabulary → SKOS (Turtle, JSON-LD) and CSV (WP-036, ADR-0011, ADR-0007).

SKOS: the concept scheme from the project header, every concept with its stored registry fields (`ResourceRdfWriter`) and the
derived `inScheme`, `topConceptOf`/`hasTopConcept`, `narrower` and `notation` (the local id of a minted concept; a kept URI keeps its
stored notation). The SKOS importer reads the file back to the same concepts. CSV: `notation` first, then every stored registry
property (`prefLabel@<lang>` per project language, then other languages found), `|` between values (a `|` or `\\` inside a
value is written `\\|` or `\\\\`, Q164), references as the target's notation, then `deprecated` and `isReplacedBy`. A cell starting
with `=`, `+`, `-` or `@` gets a leading `'` (D3).
"""

import csv
import io

from rdflib import RDF, Literal, URIRef
from rdflib.namespace import OWL, SKOS

from core.schemas.registry import PropertyInfo, registry
from core.schemas.skos import CONCEPT, CONCEPT_SCHEME
from core.services.exporters.output import RdfOutput
from core.services.exporters.resources import ProjectContent, ResourceRdfWriter
from core.services.headers import SCHEME, ProjectHeaderService
from core.services.identifiers import is_absolute_uri
from core.services.importers.mapping_header import VANN

FORMULA_START = ("=", "+", "-", "@")
SEPARATOR = "|"


def csv_value(text: str) -> str:
    """One value of a cell (Q164): `\\` and `|` inside it are escaped, so only a bare `|` separates values."""
    return text.replace("\\", "\\\\").replace(SEPARATOR, "\\" + SEPARATOR)


def csv_cell(text: str) -> str:
    """CSV injection (D3): spreadsheet programs run cells that start like a formula."""
    return "'" + text if text.startswith(FORMULA_START) else text


class VocabularyExport:
    FORMATS = ("ttl", "jsonld", "csv")
    NAME = "skos"  # the kind in the file name (WP-047 D2)

    def __init__(self, content: ProjectContent):
        self.content = content
        self.concepts = [row for row in content.rows if row["type"] == CONCEPT]
        self.notations = {row["local_id"]: self.notation(row) for row in self.concepts}

    @staticmethod
    def notation(row: dict) -> str:
        """The stored notation (kept from a file), else the local id: the minted notation, or a kept URI."""
        return (row.get("data") or {}).get("notation") or row["local_id"]

    def body(self, fmt: str, header: bool = True) -> str:
        """`header=False`: the concepts only, without the scheme's own statements (one entry, WP-212)."""
        return self.csv() if fmt == "csv" else self.rdf(fmt, header)

    # --- SKOS -----------------------------------------------------------------------------------------
    def rdf(self, fmt: str, header: bool = True) -> str:
        output = RdfOutput("skos", "dcterms", "owl", "rdfs", "vann")
        self.scheme, self.graph = URIRef(self.content.uri), output.graph
        self.writer = ResourceRdfWriter(output, self.content.namespace, self._derived)
        if header:
            self._header()
        for row in self.concepts:
            self.writer.add(row)
        return output.serialize(fmt)

    def _header(self) -> None:
        g, scheme, content = self.graph, self.scheme, self.content
        g.add((scheme, RDF.type, SKOS.ConceptScheme))
        self.writer.describe(scheme, CONCEPT_SCHEME, ProjectHeaderService(SCHEME).data_of(content.fields))
        g.add((scheme, VANN.preferredNamespaceUri, Literal(content.namespace)))
        if content.version:
            g.add((scheme, OWL.versionInfo, Literal(content.version)))
        if content.version_iri:
            g.add((scheme, OWL.versionIRI, URIRef(content.version_iri)))

    def _derived(self, concept: URIRef, row: dict) -> None:
        data = row.get("data") or {}
        self.graph.add((concept, SKOS.inScheme, self.scheme))
        broader = data.get("broader")
        if broader is None:
            self.graph.add((concept, SKOS.topConceptOf, self.scheme))
            self.graph.add((self.scheme, SKOS.hasTopConcept, concept))
        elif "ref" in broader and (parent := self.writer.reference(broader)) is not None:
            self.graph.add((parent, SKOS.narrower, concept))
        if not data.get("notation") and not is_absolute_uri(row["local_id"]):
            self.graph.add((concept, SKOS.notation, Literal(row["local_id"])))

    # --- CSV ------------------------------------------------------------------------------------------
    def csv(self) -> str:
        columns = self._columns()
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(["notation", *(header for header, _, _ in columns), "deprecated", "isReplacedBy"])
        for row in self.concepts:
            data = row.get("data") or {}
            cells = [csv_value(self.notations[row["local_id"]])]
            cells += [self._cell(prop, data.get(prop.name), lang) for _, prop, lang in columns]
            cells += [
                "true" if row.get("status") == "deprecated" else "",
                csv_value(self._text(row.get("replaced_by"))),
            ]
            writer.writerow([csv_cell(cell) for cell in cells])
        return out.getvalue()

    def _columns(self) -> list[tuple[str, PropertyInfo, str | None]]:
        """(header, property, language) for every stored property except `notation`, which comes first."""
        columns = []
        for prop in registry.properties(CONCEPT):
            if prop.derived or prop.name == "notation":
                continue
            for lang in self._languages(prop) if prop.lang else [None]:
                header = prop.name if lang in (None, "und") else prop.csv_header.format(lang=lang)
                columns.append((header, prop, lang))
        return columns

    def _languages(self, prop: PropertyInfo) -> list[str]:
        """The project languages, then other languages found in the data (sorted), untagged (`und`) last."""
        own = list(self.content.fields.get("languages") or [])
        found = {lang for row in self.concepts for lang in ((row.get("data") or {}).get(prop.name) or {})}
        others = sorted(found - set(own) - {"und"})
        return own + others + (["und"] if "und" in found else [])

    def _cell(self, prop: PropertyInfo, value, lang: str | None) -> str:
        if value is None:
            return ""
        if lang is not None:
            value = value.get(lang) if isinstance(value, dict) else None
            if value is None:
                return ""
        items = value if isinstance(value, list) else [value]
        return SEPARATOR.join(csv_value(self._text(item)) for item in items)

    def _text(self, value) -> str:
        """A reference as the target's notation (ADR-0007 `broader`), a URI reference as the URI, anything else as text."""
        if isinstance(value, dict) and "ref" in value:
            return self.notations.get(value["ref"], str(value["ref"]))
        if isinstance(value, dict):
            return str(value.get("uri") or value.get("name") or "")
        return "" if value is None else str(value)
