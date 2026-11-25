"""WP-214 task 4 (spike): time of today's writer against JSON-LD expansion, and of pyshacl on either, for one record and 1000.

Run: `SPIKE_MEASURE=1 uv run pytest -q -s spikes/jsonld/test_measure.py` (seeds the test database with `seed_demo`).
"""

import json
from collections.abc import Callable
from dataclasses import dataclass

from rdflib import Graph, URIRef

from spikes.jsonld.compare import RecordFormats, ShaclCheck, timed


@dataclass
class Measurement:
    name: str
    today: float
    jsonld: float

    def line(self) -> str:
        return f"{self.name}: today {self.today * 1000:.1f} ms, JSON-LD {self.jsonld * 1000:.1f} ms"


class Benchmark:
    def __init__(self, formats: RecordFormats):
        self.formats = formats
        self.rows = list(formats.rows())
        self.check = ShaclCheck(formats)

    def largest(self) -> tuple:
        return max(self.rows, key=lambda row: len(json.dumps(row[1])))

    def many(self, count: int) -> list[tuple]:
        return [(f"{row[0]}-{i}", row[1], row[2]) for i in range(count // len(self.rows) + 1) for row in self.rows][
            :count
        ]

    def today_graph(self, rows) -> Graph:
        writer = self.formats.writer()
        for row in rows:
            writer.add(*row)
        return writer.graph

    def jsonld_graph(self, rows) -> Callable[[], Graph]:
        """Stored documents are already JSON-LD: conversion happens outside the timed part."""
        docs = [
            (json.dumps({"@context": self.formats.contexts[row[2]], **self.formats.document(*row)})) for row in rows
        ]
        return lambda: _parse_all(docs)

    def run(self, count: int = 1000) -> list[Measurement]:
        one, many = [self.largest()], self.many(count)
        records = {URIRef(self.formats.namespace + row[0]): row[2] for row in many}
        today_many, jsonld_many = self.today_graph(many), self.jsonld_graph(many)()
        return [
            Measurement(
                "RDF of the largest record", timed(lambda: self.today_graph(one), 20), timed(self.jsonld_graph(one), 20)
            ),
            Measurement(
                f"RDF of {count} records", timed(lambda: self.today_graph(many), 3), timed(self.jsonld_graph(many), 3)
            ),
            Measurement(
                "SHACL of the largest record",
                timed(
                    lambda: self.check.run(
                        self.today_graph(one), {URIRef(self.formats.namespace + one[0][0]): one[0][2]}
                    ),
                    5,
                ),
                timed(
                    lambda: self.check.run(
                        self.jsonld_graph(one)(), {URIRef(self.formats.namespace + one[0][0]): one[0][2]}
                    ),
                    5,
                ),
            ),
            Measurement(
                f"SHACL of {count} records",
                timed(lambda: self.check.run(today_many, records)),
                timed(lambda: self.check.run(jsonld_many, records)),
            ),
        ]


def _parse_all(docs: list[str]) -> Graph:
    graph = Graph()
    for doc in docs:
        graph.parse(data=doc, format="json-ld")
    return graph
