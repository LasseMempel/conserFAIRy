"""Classes a form can document (WP-112) and properties a form section may add as fields (WP-094, Q55 option A, WP-137): read from the
snapshot of a data model release and every release it builds on (`ReleaseChain`, ADR-0029 § 3).

A property fits a class when the class is in its `domain` list (union, ADR-0029 § 5); with `inherited`, also when a listed class is
one of the class's superclasses across the chain (a KuR class gets the CRM properties of its CRM superclasses), or when it has no
domain (D3). With `reverse`, the same holds for the `range` list: the property is offered as the inverse step. Deprecated properties
are left out. The suggested value kind follows D2: datatype properties by their range, object properties are a section or a
vocabulary term (the person adding the field chooses). Each candidate names the release that defines it, marks term classes among
its value classes (ADR-0029 § 4) and whether it names or identifies a thing (`NamingProperties`).
"""

from functools import cached_property

from django.conf import settings

from core.models import Release
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.schemas.profiles import XSD
from core.services.naming_properties import NamingProperties
from core.services.profile_tree import local_name
from core.services.release_chain import ReleaseChain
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
PROPERTY_TYPES = (OBJECT_PROPERTY, DATATYPE_PROPERTY)


class PropertyCandidates:
    def __init__(self, release: Release, user=None, chain: ReleaseChain | None = None):
        """`chain`: one already built from `release` (e.g. `ReleaseChain.live`), else it is built when first needed."""
        self.release = release
        self.user = user
        self._chain = chain
        self._superclasses: dict[str, list[str]] = {}

    @cached_property
    def own_rows(self) -> dict[str, dict]:
        return ReleaseService.resources_by_uri(self.release)

    @cached_property
    def chain(self) -> ReleaseChain:
        return self._chain or ReleaseChain(self.release, self.user)

    def classes(self) -> list[dict]:
        """The release's own classes (not deprecated), by label: what a new form can document (WP-112), each with its parents."""
        return self._entries((OWL_CLASS,), "subClassOf")

    def properties(self) -> list[dict]:
        """The release's own properties (not deprecated), by label, each with its superproperties ("Based on", WP-159 D4)."""
        return self._entries(PROPERTY_TYPES, "subPropertyOf")

    def _entries(self, types: tuple[str, ...], parent_key: str) -> list[dict]:
        """Own entries of `types`, by label; `parents`: what each lists under `parent_key` as full URIs, inside the release or
        outside it (WP-159 D3). Read from this release's snapshot only, so nothing of other releases is revealed."""
        found = [
            (uri, row)
            for uri, row in self.own_rows.items()
            if row["type"] in types and row.get("status") != "deprecated"
        ]
        found.sort(key=lambda item: self._sort_label(*item))
        return [
            {
                "uri": uri,
                "label": (row.get("data") or {}).get("label") or {},
                "definition": self._definition(row.get("data") or {}),
                "parents": self._own_refs(row, parent_key),
            }
            for uri, row in found[:MAX_CANDIDATES]
        ]

    def _own_refs(self, row: dict, key: str) -> list[str]:
        """A stored reference list of an own row as full URIs: `{"ref": …}` under the release's namespace, `{"uri": …}` as it is."""
        values = (row.get("data") or {}).get(key)
        values = values if isinstance(values, list) else [values]
        namespace = ReleaseService.namespace(self.release)
        found = []
        for ref in values:
            if isinstance(ref, dict) and (ref.get("uri") or ref.get("ref")):
                found.append(ref.get("uri") or ReleaseService.uri_in(namespace, ref["ref"]))
        return found

    def is_class(self, uri: str) -> bool:
        """Whether `uri` is an own class of the release (not deprecated)."""
        row = self.own_rows.get(uri)
        return row is not None and row["type"] == OWL_CLASS and row.get("status") != "deprecated"

    def for_class(self, class_uri: str, inherited: bool = False, reverse: bool = False) -> list[dict]:
        """The fitting properties: the class in the domain (`reverse`: the range) first, then the inherited ones (superclasses
        nearest first, then those without a domain; not for `reverse`); own-release properties before built-on ones, by label
        within each. An unknown class has no own properties, so without `inherited` the list is empty."""
        ranks = {class_uri: 0}
        if inherited:
            ranks.update({uri: depth for depth, uri in enumerate(self.superclasses(class_uri), start=1)})
        side = "range" if reverse else "domain"
        found = []
        for uri, row in self.chain.rows.items():
            if row["type"] not in PROPERTY_TYPES or row.get("status") == "deprecated":
                continue
            if reverse and row["type"] == DATATYPE_PROPERTY:
                continue
            listed = self.chain.refs(uri, side)
            if listed:
                rank = min((ranks[c] for c in listed if c in ranks), default=None)
            else:
                rank = len(ranks) if inherited and not reverse else None
            if rank is not None:
                own = self.chain.origin[uri].pk == self.release.pk
                found.append(((rank, not own, self._sort_label(uri, row)), uri, row, rank))
        found.sort(key=lambda item: item[0])
        describe = self._describe_reverse if reverse else self._describe
        return [describe(uri, row, rank > 0) for _, uri, row, rank in found[:MAX_CANDIDATES]]

    def superclasses(self, class_uri: str) -> list[str]:
        """Ancestors across the chain, nearest first, each once (several parents allowed); cycles end the walk."""
        if class_uri not in self._superclasses:
            self._superclasses[class_uri] = self.chain.ancestors(class_uri, "subClassOf")
        return self._superclasses[class_uri]

    @staticmethod
    def _sort_label(uri: str, row: dict) -> str:
        label = (row.get("data") or {}).get("label") or {}
        return (label.get("en") or next(iter(label.values()), None) or local_name(uri)).casefold()

    def _describe(self, uri: str, row: dict, inherited: bool) -> dict:
        data = row.get("data") or {}
        datatype = row["type"] == DATATYPE_PROPERTY
        ranges = self.chain.refs(uri, "range")
        value_kind, field_datatype = self.value_kind(ranges[0] if ranges else None) if datatype else (None, None)
        return {
            **self._common(uri, data, inherited),
            "kind": "datatype" if datatype else "object",
            "ranges": [self._value_class(c) for c in ranges],
            "value_kind": value_kind,
            "datatype": field_datatype,
            "role": self.role(uri),
            "reverse": False,
            "inverse": None,
            "reverse_label": {},
        }

    def _describe_reverse(self, uri: str, row: dict, inherited: bool) -> dict:
        """An object property offered as inverse step: its value classes are its domain, its name the `inverseOf` partner's."""
        partner = self._inverses.get(uri)
        return {
            **self._common(uri, row.get("data") or {}, inherited),
            "kind": "object",
            "ranges": [self._value_class(c) for c in self.chain.refs(uri, "domain")],
            "value_kind": None,
            "datatype": None,
            "role": None,
            "reverse": True,
            "inverse": partner,
            "reverse_label": self._label(partner),
        }

    def _common(self, uri: str, data: dict, inherited: bool) -> dict:
        return {
            "uri": uri,
            "label": data.get("label") or {},
            "definition": self._definition(data),
            "inherited": inherited,
            "source": self.chain.source(uri),
        }

    @cached_property
    def _inverses(self) -> dict[str, str]:
        """`inverseOf` is stored once (ADR-0029 § 6): partners in both directions."""
        pairs = {}
        for uri, row in self.chain.rows.items():
            if row["type"] == OBJECT_PROPERTY:
                for partner in self.chain.refs(uri, "inverseOf"):
                    pairs.setdefault(uri, partner)
                    pairs.setdefault(partner, uri)
        return pairs

    def _value_class(self, uri: str) -> dict:
        return {"uri": uri, "label": self._label(uri), "term": self.is_term(uri)}

    def is_term(self, class_uri: str) -> bool:
        """A term class (ADR-0029 § 4): a term root or (transitively, across the chain) a subclass of one."""
        roots = set(settings.TERM_ROOTS)
        return class_uri in roots or bool(roots.intersection(self.superclasses(class_uri)))

    def role(self, uri: str, value_class: str | None = None) -> str | None:
        """`name`, `identifier` or None (`NamingProperties`); the range is `value_class` (a qualified step's class) if given."""
        ranges = [value_class] if value_class else self.chain.refs(uri, "range")
        parents = self.chain.ancestors(uri, "subPropertyOf")
        for parent in parents if not ranges else []:  # without a range: that of the nearest superproperty stating one
            ranges = self.chain.refs(parent, "range")
            if ranges:
                break
        range_lineage = {c for r in ranges for c in (r, *self.superclasses(r))}
        return NamingProperties.role({uri, *parents}, range_lineage)

    @staticmethod
    def _definition(data: dict) -> dict:
        """The definition, else the first comment per language."""
        comment = {lang: values[0] for lang, values in (data.get("comment") or {}).items() if values}
        return data.get("definition") or comment

    def _label(self, uri: str | None) -> dict:
        row = self.chain.rows.get(uri) if uri else None
        return ((row or {}).get("data") or {}).get("label") or {}

    @staticmethod
    def value_kind(range_uri: str | None) -> tuple[str, str | None]:
        """(value kind, datatype) of a new field on a datatype property with this range (D2); unknown ranges are text."""
        name = range_uri[len(XSD) :] if range_uri and range_uri.startswith(XSD) else None
        kind = VALUE_KIND_BY_RANGE.get(name or "", "text")
        if kind == "uri":
            return kind, None
        return kind, range_uri if name else XSD + "string"
