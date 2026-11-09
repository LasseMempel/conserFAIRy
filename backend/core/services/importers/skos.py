"""SKOS graph → concept scheme, concepts, deprecations and an import report (WP-014, docs/import-formats.md § SKOS vocabulary).

Strict (Q27): every problem is collected and the whole file is rejected; only literals in web-link properties are dropped.
"""
import os
import re
from collections import Counter, defaultdict
from dataclasses import dataclass

from pydantic import ValidationError
from rdflib import RDF, BNode, Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL, SKOS

from core.schemas.registry import PropertyInfo, registry
from core.schemas.releases import VERSION_PATTERN
from core.schemas.skos import CONCEPT, CONCEPT_SCHEME, ConceptScheme
from core.services.errors import Invalid

VANN = Namespace("http://purl.org/vocab/vann/")
ORCID_URI = re.compile(r"https?://(?:sandbox\.)?orcid\.org/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])")
# Read by the importer itself (or derived, ADR-0011): neither stored as data nor reported as unknown.
HANDLED_CONCEPT = {RDF.type, SKOS.inScheme, SKOS.topConceptOf, SKOS.narrower, OWL.deprecated, DCTERMS.isReplacedBy}
HANDLED_SCHEME = {RDF.type, SKOS.hasTopConcept, VANN.preferredNamespaceUri, OWL.versionInfo, DCTERMS.rights}
MAX_LISTED = 200
RIGHTS_WARNING = ("You are responsible for checking that the license allows use, modification and republication "
                  "of this vocabulary (ADR-0020).")


@dataclass
class SkosImport:
    scheme_uri: str
    scheme: dict  # validated by ConceptScheme
    items: list[tuple[str, str, dict]]  # (type, local_id = concept URI, data) for ResourceService.bulk_create
    deprecations: dict[str, dict | None]  # local_id → replaced_by reference (None = no replacement)
    version: str
    detected_namespace: str | None
    report: dict


class SkosMapper:
    def __init__(self, graph: Graph):
        self.graph = graph
        self.errors: list[str] = []
        self.unknown: Counter[str] = Counter()
        self.dropped: list[dict] = []
        self.untagged = 0
        self.concepts: set[URIRef] = set()

    # --- entry point -------------------------------------------------------------
    def map(self) -> SkosImport:
        scheme = self._scheme_subject()
        concepts = sorted(set(self.graph.subjects(RDF.type, SKOS.Concept)), key=str)
        self.errors += [f"{c}: a concept needs an IRI" for c in concepts if isinstance(c, BNode)][:MAX_LISTED]
        self.concepts = {c for c in concepts if isinstance(c, URIRef)}
        scheme_data = self._scheme_data(scheme)
        items = [(CONCEPT, str(c), self._values(c, CONCEPT, HANDLED_CONCEPT)) for c in sorted(self.concepts, key=str)]
        self._parents_from_narrower({lid: data for _, lid, data in items})
        for _, lid, data in items:
            if not data.get("prefLabel"):
                self.errors.append(f"{lid}: no skos:prefLabel")
        deprecations = self._deprecations()
        version = self._version(scheme)
        if self.errors:
            raise Invalid("Import rejected.", self.errors[:MAX_LISTED])
        namespace = self._detected_namespace(scheme)
        report = self._report(scheme, items, deprecations, version, namespace)
        return SkosImport(str(scheme), scheme_data, items, deprecations, version, namespace, report)

    # --- scheme ------------------------------------------------------------------
    def _scheme_subject(self) -> URIRef:
        schemes = sorted(set(self.graph.subjects(RDF.type, SKOS.ConceptScheme)), key=str)
        if not schemes:
            raise Invalid("The file contains no skos:ConceptScheme.", ["Exactly one concept scheme per file is required."])
        if len(schemes) > 1:
            raise Invalid("The file contains more than one skos:ConceptScheme.", [str(s) for s in schemes[:20]])
        if not isinstance(schemes[0], URIRef):
            raise Invalid("The concept scheme needs an IRI.", ["The skos:ConceptScheme is a blank node."])
        return schemes[0]

    def _scheme_data(self, scheme: URIRef) -> dict:
        data = self._values(scheme, CONCEPT_SCHEME, HANDLED_SCHEME)
        try:
            return ConceptScheme.model_validate(data).model_dump(mode="json", exclude_none=True)
        except ValidationError as exc:
            self.errors += [f"{scheme} {'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()]
            return {}

    def _version(self, scheme: URIRef) -> str:
        value = self.graph.value(scheme, OWL.versionInfo)
        version = str(value).strip() if value is not None else "1"
        if not VERSION_PATTERN.fullmatch(version):
            self.errors.append(f"{scheme} owl:versionInfo {version[:60]!r}: a release version is 1-50 letters, digits, '.' "
                               "or '-' (Q25)")
        return version

    def _detected_namespace(self, scheme: URIRef) -> str | None:
        """vann:preferredNamespaceUri, else the longest common prefix of the concept URIs up to the last '/' or '#'."""
        preferred = self.graph.value(scheme, VANN.preferredNamespaceUri)
        if preferred is not None:
            return str(preferred)
        prefix = os.path.commonprefix([str(c) for c in self.concepts])
        cut = max(prefix.rfind("/"), prefix.rfind("#"))
        return prefix[: cut + 1] if cut > len("https://") else None

    # --- values ------------------------------------------------------------------
    def _values(self, subject, type_iri: str, handled: set) -> dict:
        props = {p.iri: p for p in registry.properties(type_iri) if not p.derived}
        data: dict = {}
        for predicate, obj in sorted(self.graph.predicate_objects(subject)):
            if predicate in handled:
                continue
            prop = props.get(str(predicate))
            if prop is None:
                self.unknown[str(predicate)] += 1
                continue
            value = self._value(subject, prop, obj)
            if value is not None:
                self._assign(subject, data, prop, value, obj)
        return data

    def _value(self, subject, prop: PropertyInfo, obj):
        if prop.kind in ("uri", "ref") and isinstance(obj, Literal):
            if prop.kind == "uri":  # Q27: the only tolerated problem
                self.dropped.append({"subject": str(subject), "property": prop.name, "value": str(obj)[:200]})
            else:
                self.errors.append(f"{subject} {prop.name}: {str(obj)[:60]!r} is a literal, an IRI is required")
            return None
        if isinstance(obj, BNode):
            self.errors.append(f"{subject} {prop.name}: blank nodes are not supported")
            return None
        if prop.kind == "uri":
            return str(obj)
        if prop.kind == "ref":
            return {"ref": str(obj)} if obj in self.concepts else {"uri": str(obj)}
        if prop.kind == "agent":
            match = ORCID_URI.fullmatch(str(obj)) if isinstance(obj, URIRef) else None
            return {"orcid": match.group(1), "name": match.group(1)} if match else {"name": str(obj)}
        if not isinstance(obj, Literal):
            self.errors.append(f"{subject} {prop.name}: <{obj}> is an IRI, a literal is required")
            return None
        return str(obj)

    def _assign(self, subject, data: dict, prop: PropertyInfo, value, obj) -> None:
        if prop.lang:
            lang = obj.language.lower() if isinstance(obj, Literal) and obj.language else None
            if lang is None:
                self.untagged += 1
                lang = "und"
            target = data.setdefault(prop.name, {})
            if prop.multi:
                target.setdefault(lang, []).append(value)
            elif target.setdefault(lang, value) != value:
                self.errors.append(f"{subject} {prop.name}: more than one value in language {lang!r}")
        elif prop.multi:
            data.setdefault(prop.name, []).append(value)
        elif data.setdefault(prop.name, value) != value:
            self.errors.append(f"{subject} {prop.name}: more than one value (MVP: single value)")

    def _parents_from_narrower(self, data_by_id: dict[str, dict]) -> None:
        """A hierarchy given only as skos:narrower becomes broader; contradictions are errors."""
        parents: dict[str, set[str]] = defaultdict(set)
        for parent in self.concepts:
            for child in self.graph.objects(parent, SKOS.narrower):
                if child in self.concepts:
                    parents[str(child)].add(str(parent))
        for child, found in parents.items():
            stated = data_by_id[child].get("broader", {}).get("ref")
            if stated is None and len(found) == 1:
                data_by_id[child]["broader"] = {"ref": next(iter(found))}
            elif stated is None or found != {stated}:
                listed = ", ".join(sorted(found | ({stated} if stated else set())))
                self.errors.append(f"{child}: more than one parent ({listed}); MVP allows one broader")

    def _deprecations(self) -> dict[str, dict | None]:
        result = {}
        for concept in self.concepts:
            flag = self.graph.value(concept, OWL.deprecated)
            if not (isinstance(flag, Literal) and str(flag).strip().lower() in ("true", "1")):  # "false", 0 or an IRI: not deprecated
                continue
            replacement = self.graph.value(concept, DCTERMS.isReplacedBy)
            if replacement == concept:
                self.errors.append(f"{concept} isReplacedBy: a concept cannot replace itself")
                continue
            if isinstance(replacement, Literal):
                self.dropped.append({"subject": str(concept), "property": "isReplacedBy", "value": str(replacement)[:200]})
                replacement = None
            result[str(concept)] = None if replacement is None else (
                {"ref": str(replacement)} if replacement in self.concepts else {"uri": str(replacement)})
        return result

    # --- report ------------------------------------------------------------------
    def _report(self, scheme: URIRef, items, deprecations, version: str, namespace: str | None) -> dict:
        license_iri = self.graph.value(scheme, DCTERMS.license)
        rights = self.graph.value(scheme, DCTERMS.rights)
        found = str(license_iri) if license_iri is not None else (str(rights) if rights is not None else None)
        subjects = {s for s in self.graph.subjects() if isinstance(s, URIRef)} - self.concepts - {scheme}
        return {
            "scheme": str(scheme),
            "concepts": len(items),
            "deprecated": len(deprecations),
            "version": version,
            "detected_namespace": namespace,
            "license": {"found": found or "unknown", "warning": RIGHTS_WARNING},
            "unknown_predicates": dict(self.unknown.most_common(100)),
            "dropped_literal_links": self.dropped[:MAX_LISTED],
            "literals_without_language": self.untagged,
            "ignored_subjects": len(subjects),
        }
