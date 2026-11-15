"""Classes a form can document (WP-112) and properties a form section may add as fields (WP-094, Q55 option A): read from the
snapshot of a data model release.

A property fits a class when the class is in its `domain` list (union, ADR-0029 § 5); with `inherited`, also when a listed class is
one of the class's superclasses inside the release, or when it has no domain (D3). Deprecated properties are left out. The suggested value kind follows D2:
datatype properties by their range, object properties are a section or a vocabulary term (the person adding the field chooses).
"""

from core.models import Release
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.schemas.profiles import XSD
from core.services.profile_tree import local_name
from core.services.releases import ReleaseService

# Every value type the ontology editor offers (WP-124 D1) has its range here; `boolean` is text with xsd:boolean (checkbox allowed).
VALUE_KIND_BY_RANGE = {
    "string": "text",
    "decimal": "number",
    "integer": "number",
    "date": "date",
    "gYear": "date",
    "anyURI": "uri",
    "boolean": "text",
}
MAX_CANDIDATES = 1000


class PropertyCandidates:
    def __init__(self, release: Release):
        self.namespace = ReleaseService.namespace(release)
        self.rows = ReleaseService.resources_by_uri(release)

    def classes(self) -> list[dict]:
        """The release's own classes (not deprecated), by label: what a new form can document (WP-112)."""
        found = [(uri, row) for uri, row in self.rows.items() if self.is_class(uri)]
        found.sort(key=lambda item: self._sort_label(*item))
        return [
            {
                "uri": uri,
                "label": (row.get("data") or {}).get("label") or {},
                "definition": self._definition(row.get("data") or {}),
            }
            for uri, row in found[:MAX_CANDIDATES]
        ]

    def is_class(self, uri: str) -> bool:
        row = self.rows.get(uri)
        return row is not None and row["type"] == OWL_CLASS and row.get("status") != "deprecated"

    def for_class(self, class_uri: str, inherited: bool = False) -> list[dict]:
        """The fitting properties: the class in the domain first, then the inherited ones (superclasses nearest first, no domain last);
        by label within each. An unknown class has no own properties, so without `inherited` the list is empty."""
        ranks = {class_uri: 0}
        if inherited:
            ranks.update({uri: depth for depth, uri in enumerate(self.superclasses(class_uri), start=1)})
        found = []
        for uri, row in self.rows.items():
            if row["type"] not in (OBJECT_PROPERTY, DATATYPE_PROPERTY) or row.get("status") == "deprecated":
                continue
            domain = self._uris((row.get("data") or {}).get("domain"))
            rank = (
                min((ranks[d] for d in domain if d in ranks), default=None)
                if domain
                else (len(ranks) if inherited else None)
            )
            if rank is not None:
                found.append((rank, uri, row))
        found.sort(key=lambda item: (item[0], self._sort_label(item[1], item[2])))
        return [self._describe(uri, row, rank > 0) for rank, uri, row in found[:MAX_CANDIDATES]]

    def superclasses(self, class_uri: str) -> list[str]:
        """Ancestors inside the release, nearest first, each once (several parents allowed); cycles end the walk."""
        seen, order, level = {class_uri}, [], [class_uri]
        while level:
            parents = []
            for uri in level:
                row = self.rows.get(uri)
                if row is None or row["type"] != OWL_CLASS:
                    continue
                for ref in (row.get("data") or {}).get("subClassOf") or []:
                    parent = self._uri(ref)
                    if parent and parent not in seen:
                        seen.add(parent)
                        order.append(parent)
                        parents.append(parent)
            level = parents
        return order

    def _uris(self, refs: list[dict] | None) -> list[str]:
        return [uri for uri in map(self._uri, refs or []) if uri]

    def _uri(self, ref: dict | None) -> str | None:
        """A stored reference as a full URI (`{"ref": local_id}` under the release's namespace, `{"uri": …}` as it is)."""
        if not isinstance(ref, dict):
            return None
        if ref.get("uri"):
            return ref["uri"]
        local = ref.get("ref")
        return ReleaseService.uri_in(self.namespace, local) if local else None

    @staticmethod
    def _sort_label(uri: str, row: dict) -> str:
        label = (row.get("data") or {}).get("label") or {}
        return (label.get("en") or next(iter(label.values()), None) or local_name(uri)).casefold()

    def _describe(self, uri: str, row: dict, inherited: bool) -> dict:
        data = row.get("data") or {}
        datatype = row["type"] == DATATYPE_PROPERTY
        ranges = self._uris(data.get("range"))
        range_uri = ranges[0] if ranges else None  # one class until the designer chooses among several (WP-136/137)
        value_kind, field_datatype = self.value_kind(range_uri) if datatype else (None, None)
        return {
            "uri": uri,
            "label": data.get("label") or {},
            "definition": self._definition(data),
            "kind": "datatype" if datatype else "object",
            "range": range_uri,
            "ranges": ranges,
            "value_kind": value_kind,
            "datatype": field_datatype,
            "inherited": inherited,
            "range_label": self._label(range_uri),
        }

    @staticmethod
    def _definition(data: dict) -> dict:
        """The definition, else the first comment per language."""
        comment = {lang: values[0] for lang, values in (data.get("comment") or {}).items() if values}
        return data.get("definition") or comment

    def _label(self, uri: str | None) -> dict:
        row = self.rows.get(uri) if uri else None
        return ((row or {}).get("data") or {}).get("label") or {}

    @staticmethod
    def value_kind(range_uri: str | None) -> tuple[str, str | None]:
        """(value kind, datatype) of a new field on a datatype property with this range (D2); unknown ranges are text."""
        name = range_uri[len(XSD) :] if range_uri and range_uri.startswith(XSD) else None
        kind = VALUE_KIND_BY_RANGE.get(name or "", "text")
        if kind == "uri":
            return kind, None
        return kind, range_uri if name else XSD + "string"
