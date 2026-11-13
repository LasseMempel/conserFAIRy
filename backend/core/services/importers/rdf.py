"""Safe RDF parsing for uploads (ADR-0018): bytes in memory, format whitelist, size limit, never any network access."""
import json
import pyexpat

from django.conf import settings
from rdflib import Graph

from core.services.errors import Invalid, TooLarge

FORMATS = {".ttl": "turtle", ".jsonld": "json-ld", ".json": "json-ld", ".rdf": "xml", ".owl": "xml", ".xml": "xml"}


def _remote_contexts(node) -> bool:
    """True if a JSON-LD document references a context by URL (rdflib would fetch it) or uses @import."""
    if isinstance(node, list):
        return any(_remote_contexts(item) for item in node)
    if not isinstance(node, dict):
        return False
    context = node.get("@context")
    contexts = context if isinstance(context, list) else [context]
    if any(isinstance(c, str) for c in contexts) or any(isinstance(c, dict) and "@import" in c for c in contexts):
        return True
    return any(_remote_contexts(value) for value in node.values())


class RdfReader:
    """Turtle, JSON-LD and RDF/XML into an rdflib Graph.

    - Turtle: `owl:imports` and `@base` are never dereferenced by rdflib.
    - JSON-LD: documents with remote contexts are rejected before parsing (rdflib would fetch them).
    - RDF/XML: the expat parser does not resolve external entities (checked by tests with the network blocked); a first plain
      expat pass enforces expat's entity amplification limit, which rdflib's xml.sax path does not apply in time (an
      entity bomb took minutes there, 0.1 s here).
    """

    def __init__(self, max_bytes: int | None = None):
        self.max_bytes = max_bytes or settings.UPLOAD_MAX_BYTES

    @staticmethod
    def format_for(filename: str) -> str:
        suffix = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        if suffix not in FORMATS:
            raise Invalid("Unsupported file type.", [f"Use one of: {', '.join(sorted(FORMATS))}."])
        return FORMATS[suffix]

    def read(self, content: bytes, filename: str) -> Graph:
        if len(content) > self.max_bytes:
            raise TooLarge(f"The file is larger than {self.max_bytes // (1024 * 1024)} MB.")
        rdf_format = self.format_for(filename)
        if rdf_format == "json-ld":
            self._check_json_ld(content)
        if rdf_format == "xml":
            self._check_xml(content)
        try:
            return Graph().parse(data=content, format=rdf_format)
        except Exception as exc:  # noqa: BLE001 - every parser error becomes a readable 422, never a stack trace
            first_line = str(exc).strip().splitlines()[0] if str(exc).strip() else type(exc).__name__
            raise Invalid("The file could not be read as RDF.", [first_line[:300]]) from None

    @staticmethod
    def _check_xml(content: bytes) -> None:
        """Well-formedness and entity expansion check with raw expat (no handlers: external entities are never loaded)."""
        try:
            pyexpat.ParserCreate().Parse(content, True)
        except pyexpat.ExpatError as exc:
            raise Invalid("The file could not be read as RDF.", [f"XML: {exc}"[:300]]) from None

    @staticmethod
    def _check_json_ld(content: bytes) -> None:
        """Both steps recurse once per nesting level of the file: a deep file raises RecursionError, which is a parse error here."""
        try:
            document = json.loads(content)
            remote = _remote_contexts(document)
        except ValueError:
            raise Invalid("The file could not be read as RDF.", ["not valid JSON"]) from None
        except RecursionError:
            raise Invalid("The file could not be read as RDF.", ["JSON nested too deeply"]) from None
        if remote:
            raise Invalid("Remote JSON-LD contexts are not supported.",
                          ["Embed the @context in the file; conserFAIRy never loads files from the network."])
