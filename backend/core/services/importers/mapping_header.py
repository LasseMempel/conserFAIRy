"""Header reads of RdfMapper (split in WP-152): release version and version IRI, namespace, license, common report."""

import os
from urllib.parse import urlsplit

from rdflib import Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL

from core.schemas.releases import VERSION_PATTERN
from core.services.identifiers import is_valid_iri

VANN = Namespace("http://purl.org/vocab/vann/")
MAX_LISTED = 200

RIGHTS_WARNING = (
    "You are responsible for checking that the license allows use, modification and republication "
    "of this {what} (ADR-0020)."
)


class HeaderReads:
    """Mixin of RdfMapper; reads `graph`, `elements` and the report counters, sets `version_source`, calls `fail`."""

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
