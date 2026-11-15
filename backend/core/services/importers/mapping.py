"""Shared RDF → registry mapping for importers (WP-014, WP-015): values, language maps, deprecations, header data.

Strict (Q27): problems are collected in `errors` and the importer rejects the whole file; only literals in web-link
properties are dropped and reported. Fallbacks that help every upload (ADR-0029 § 1): an overlong comment or definition is
shortened, a prose `owl:versionInfo` gives way to the last segment of `owl:versionIRI`.
"""

import os
import re
from collections import Counter
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from pydantic import BaseModel, ValidationError
from rdflib import RDF, RDFS, BNode, Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL, SH, SKOS

from core.schemas.registry import PropertyInfo, registry
from core.schemas.releases import VERSION_PATTERN
from core.services.errors import ErrorItem, Invalid
from core.services.identifiers import is_valid_iri
from core.services.profile_tree import local_name

VANN = Namespace("http://purl.org/vocab/vann/")
ORCID_URI = re.compile(r"https?://(?:sandbox\.)?orcid\.org/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])")
MAX_LISTED = 200
LABELS = (SKOS.prefLabel, RDFS.label, SH.name, DCTERMS.title)  # the name of a subject in messages (ADR-0027 `label`)
TEXT_LIMIT = 10_000  # `SafeText`
SHORTENED = {"comment", "definition"}  # long texts that are cut instead of refused (ADR-0029 § 1)
SHORT_LENGTH = 2_000
RIGHTS_WARNING = (
    "You are responsible for checking that the license allows use, modification and republication "
    "of this {what} (ADR-0020)."
)


def shorten(text: str) -> str:
    """The text cut before SHORT_LENGTH characters at the last paragraph end, else sentence end, else word end, plus " …"."""
    head = text[:SHORT_LENGTH]
    cut = head.rfind("\n\n")
    if cut <= 0:
        cut = max(head.rfind(mark) for mark in (". ", "! ", "? ", ".\n")) + 1  # keeps the full stop
    if cut <= 0:
        cut = head.rfind(" ")
    return (head[:cut] if cut > 0 else head).rstrip() + " …"


@dataclass
class MappedImport:
    """What a mapper hands to the import service."""

    source_uri: str  # concept scheme or owl:Ontology IRI
    header: dict  # validated project-level data (ConceptScheme, OntologyHeader)
    items: list[tuple[str, str, dict]]  # (type, local_id = element URI, data) for ResourceService.bulk_create
    deprecations: dict[str, dict | None]  # local_id → replaced_by reference (None = no replacement)
    version: str
    detected_namespace: str | None
    report: dict
    imports: list[str] = field(default_factory=list)  # owl:imports IRIs (never fetched)
    version_iri: str | None = None  # owl:versionIRI of the scheme/ontology (ADR-0025 B2)
    extra: dict = field(default_factory=dict)  # importer-specific content (e.g. profile fields)


class RdfMapper:
    """Base class: maps the triples of one subject onto the registry properties of a type.

    Subclasses set `elements` (the URIRefs that become resources of the project) before mapping values, so that
    references to them become `{"ref"}` and everything else `{"uri"}`.
    """

    def __init__(self, graph: Graph):
        self.graph = graph
        self.errors: list[ErrorItem] = []
        self.unknown: Counter[str] = Counter()
        self.dropped: list[dict] = []
        self.untagged = 0
        self.shortened: set[str] = set()  # subjects with a shortened text
        self.version_source = "default"  # where `version` came from: "versionInfo" | "versionIRI" | "default"
        self.elements: set[URIRef] = set()

    # --- hooks -------------------------------------------------------------------
    def skip(self, subject, predicate, obj) -> bool:
        """True if the triple is handled elsewhere (e.g. an ignored OWL axiom); called for registry properties only."""
        return False

    # --- errors ------------------------------------------------------------------
    def name(self, subject) -> dict[str, str] | str:
        """The labels of a subject as a language map (first per language), else the last segment of its IRI."""
        for predicate in LABELS:
            found: dict[str, str] = {}
            for literal in sorted(self.graph.objects(subject, predicate), key=str):
                if isinstance(literal, Literal):
                    found.setdefault(literal.language.lower() if literal.language else "und", str(literal)[:200])
            if found:
                return found
        return local_name(str(subject)) or str(subject)

    def fail(self, code: str, text: str, subject=None, **params) -> None:
        """Collect one problem of the file; `subject` becomes the `label` param."""
        self.errors.append(
            ErrorItem(text, code, {**({"label": self.name(subject)} if subject is not None else {}), **params})
        )

    def rejected(self) -> Invalid:
        return Invalid("Import rejected.", self.errors[:MAX_LISTED], code="import.rejected")

    # --- values ------------------------------------------------------------------
    def values(self, subject, type_iri: str, handled: set) -> dict:
        props = {p.iri: p for p in registry.properties(type_iri) if not p.derived}
        data: dict = {}
        for predicate, obj in sorted(self.graph.predicate_objects(subject)):
            if predicate in handled:
                continue
            prop = props.get(str(predicate))
            if prop is None:
                self.unknown[str(predicate)] += 1
                continue
            if self.skip(subject, predicate, obj):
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
                self.fail(
                    "import.literal_not_iri",
                    f"{subject} {prop.name}: {str(obj)[:60]!r} is a literal, an IRI is required",
                    subject,
                    property=prop.name,
                )
            return None
        if isinstance(obj, BNode):
            self.fail(
                "import.blank_node",
                f"{subject} {prop.name}: blank nodes are not supported",
                subject,
                property=prop.name,
            )
            return None
        if prop.kind == "uri":
            return str(obj)
        if prop.kind == "ref":
            return self.reference(obj)
        if prop.kind == "agent":
            match = ORCID_URI.fullmatch(str(obj)) if isinstance(obj, URIRef) else None
            return {"orcid": match.group(1), "name": match.group(1)} if match else {"name": str(obj)}
        if not isinstance(obj, Literal):
            self.fail(
                "import.iri_not_literal",
                f"{subject} {prop.name}: <{obj}> is an IRI, a literal is required",
                subject,
                property=prop.name,
            )
            return None
        if prop.name in SHORTENED and len(str(obj)) > TEXT_LIMIT:
            self.shortened.add(str(subject))
            return shorten(str(obj))
        return str(obj)

    def reference(self, obj: URIRef) -> dict:
        return {"ref": str(obj)} if obj in self.elements else {"uri": str(obj)}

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
                self.language_twice(subject, prop.name, lang)
        elif prop.multi:
            data.setdefault(prop.name, []).append(value)
        elif data.setdefault(prop.name, value) != value:
            self.fail(
                "import.value_twice",
                f"{subject} {prop.name}: more than one value (MVP: single value)",
                subject,
                property=prop.name,
            )

    def language_twice(self, subject, name: str, lang: str) -> None:
        text = f"{subject} {name}: more than one value in language {lang!r}"
        if name == "prefLabel":
            self.fail("skos.pref_label_twice", text, subject, lang=lang)
        else:
            self.fail("import.language_twice", text, subject, property=name, lang=lang)

    def header(self, subject: URIRef, type_iri: str, model: type[BaseModel], handled: set) -> dict:
        """Project-level data (concept scheme, ontology header) validated by its model."""
        data = self.values(subject, type_iri, handled)
        try:
            return model.model_validate(data).model_dump(mode="json", exclude_none=True)
        except ValidationError as exc:
            self.errors += [
                item.about(str(subject), self.name(subject), sep=" ") for item in ErrorItem.from_validation(exc)
            ]
            return {}

    # --- shared reads ------------------------------------------------------------------
    def single_subject(self, type_iri: URIRef, name: str, missing_code: str, several_code: str) -> URIRef:
        """The one subject of a type the file must contain (concept scheme, ontology); a blank node counts as missing."""
        subjects = sorted(set(self.graph.subjects(RDF.type, type_iri)), key=str)
        if not subjects:
            raise Invalid(
                f"The file contains no {name}.", [f"Exactly one {name} per file is required."], code=missing_code
            )
        if len(subjects) > 1:
            raise Invalid(
                f"The file contains more than one {name}.",
                [ErrorItem(str(s), "import.element", {"label": self.name(s)}) for s in subjects[:20]],
                code=several_code,
            )
        if not isinstance(subjects[0], URIRef):
            raise Invalid(f"The {name} needs an IRI.", [f"The {name} is a blank node."], code=missing_code)
        return subjects[0]

    def version(self, subject: URIRef, required: bool = True) -> str:
        """The base release version: `owl:versionInfo`; when that is prose, the last path segment of `owl:versionIRI` if that
        is a valid version (`…/cidoc-crm/7.1.3/`); no versionInfo: "1". `required=False` (no base release) only reports."""
        value = self.graph.value(subject, OWL.versionInfo)
        if value is None:
            return "1"
        version = str(value).strip()
        self.version_source = "versionInfo"
        if not VERSION_PATTERN.fullmatch(version) and (from_iri := self._version_from_iri(subject)):
            self.version_source = "versionIRI"
            return from_iri
        if required and not VERSION_PATTERN.fullmatch(version):
            self.fail(
                "import.version_invalid",
                f"{subject} owl:versionInfo {version[:60]!r}: a release version is 1-50 letters, "
                "digits, '.' or '-' (Q25)",
                version=version[:60],
            )
        return version

    def _version_from_iri(self, subject: URIRef) -> str | None:
        values = list(self.graph.objects(subject, OWL.versionIRI))
        if len(values) != 1 or not isinstance(values[0], URIRef):
            return None
        segments = [s for s in urlsplit(str(values[0])).path.split("/") if s]
        return segments[-1] if segments and VERSION_PATTERN.fullmatch(segments[-1]) else None

    def version_iri(self, subject: URIRef, required: bool = True) -> str | None:
        """owl:versionIRI, kept on the base release; anything but one IRI is rejected when a base release is made."""
        values = list(self.graph.objects(subject, OWL.versionIRI))
        if not values:
            return None
        if len(values) == 1 and isinstance(values[0], URIRef) and is_valid_iri(str(values[0])):
            return str(values[0])
        if required:
            self.fail("import.version_iri_invalid", f"{subject} owl:versionIRI: exactly one IRI is allowed")
        return None

    def detected_namespace(self, subject: URIRef) -> str | None:
        """vann:preferredNamespaceUri, else the longest common prefix of the element URIs up to the last '/' or '#'."""
        preferred = self.graph.value(subject, VANN.preferredNamespaceUri)
        if preferred is not None:
            return str(preferred)
        prefix = os.path.commonprefix([str(e) for e in self.elements])
        cut = max(prefix.rfind("/"), prefix.rfind("#"))
        return prefix[: cut + 1] if cut > len("https://") else None

    def deprecations(self) -> dict[str, dict | None]:
        """`owl:deprecated true` → deprecated; `dcterms:isReplacedBy` → replacement reference (ADR-0020)."""
        result = {}
        for element in self.elements:
            flag = self.graph.value(element, OWL.deprecated)
            if not (
                isinstance(flag, Literal) and str(flag).strip().lower() in ("true", "1")
            ):  # "false", 0 or an IRI: not deprecated
                continue
            replacement = self.graph.value(element, DCTERMS.isReplacedBy)
            if replacement == element:
                self.fail(
                    "import.replaces_itself", f"{element} isReplacedBy: an element cannot replace itself", element
                )
                continue
            if isinstance(replacement, Literal):
                self.dropped.append(
                    {"subject": str(element), "property": "isReplacedBy", "value": str(replacement)[:200]}
                )
                replacement = None
            result[str(element)] = None if replacement is None else self.reference(replacement)
        return result

    def license_report(self, subject: URIRef, what: str) -> dict:
        """The license stated in the file (or `unknown`) and the rights warning (no gate on import, ADR-0020)."""
        license_iri = self.graph.value(subject, DCTERMS.license)
        rights = self.graph.value(subject, DCTERMS.rights)
        found = str(license_iri) if license_iri is not None else (str(rights) if rights is not None else None)
        return {"found": found or "unknown", "warning": RIGHTS_WARNING.format(what=what)}

    def common_report(self) -> dict:
        return {
            "unknown_predicates": dict(self.unknown.most_common(100)),
            "dropped_literal_links": self.dropped[:MAX_LISTED],
            "literals_without_language": self.untagged,
            "shortened_texts": sorted(self.shortened)[:MAX_LISTED],
            "shortened_texts_total": len(self.shortened),
        }
