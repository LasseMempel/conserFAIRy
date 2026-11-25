"""WP-215 task 2 (spike): LinkML's own generators on a schema dict, timed. Nothing is fetched: `linkml:types` ships with
linkml-runtime, every other import is refused (ADR-0018; the tests also block the network)."""

import json
import time
from contextlib import contextmanager

import yaml
from linkml.generators.jsonldcontextgen import ContextGenerator
from linkml.generators.jsonschemagen import JsonSchema, JsonSchemaGenerator
from linkml.generators.shaclgen import ShaclGenerator
from rdflib import Graph

LOCAL_IMPORTS = ("linkml:types",)


class ForeignImport(ValueError):
    pass


@contextmanager
def _names(preserve: bool):
    """The JSON Schema generator turns `-` into `_` in property names unless a class flag says otherwise."""
    before = JsonSchema.PRESERVE_NAMES
    JsonSchema.PRESERVE_NAMES = preserve
    try:
        yield
    finally:
        JsonSchema.PRESERVE_NAMES = before


class Artefacts:
    def __init__(self, schema: dict):
        unknown = [i for i in schema.get("imports", []) if i not in LOCAL_IMPORTS]
        if unknown:
            raise ForeignImport(f"imports outside the shipped types: {unknown}")
        self.schema = schema
        self.text = yaml.safe_dump(schema, allow_unicode=True, sort_keys=False)
        self.seconds: dict[str, float] = {}

    def _timed(self, name: str, run):
        start = time.perf_counter()
        out = run()
        self.seconds[name] = time.perf_counter() - start
        return out

    def json_schema(self, top: str, preserve_names: bool = True) -> dict:
        """The generated `$defs` with `top` as the root (one generator run serves every class form)."""
        with _names(preserve_names):
            text = self._timed("json_schema", lambda: JsonSchemaGenerator(self.text, top_class=top).serialize())
        return json.loads(text)

    @staticmethod
    def rooted(generated: dict, name: str) -> dict:
        root = {
            k: v for k, v in generated.items() if k not in ("properties", "required", "additionalProperties", "type")
        }
        return {**root, "$ref": f"#/$defs/{name}"}

    def shacl(self, **options) -> Graph:
        text = self._timed("shacl", lambda: ShaclGenerator(self.text, **options).serialize())
        return Graph().parse(data=text, format="turtle")

    def context(self) -> dict:
        text = self._timed("context", lambda: ContextGenerator(self.text, xsd_anyuri_as_iri=True).serialize())
        return json.loads(text)["@context"]

    def all(self, top: str) -> float:
        """Seconds to generate the three artefacts the app would keep (JSON Schema, SHACL, context)."""
        self.json_schema(top)
        self.shacl()
        self.context()
        return sum(self.seconds.values())
