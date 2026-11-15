"""SKOS graph → concept scheme, concepts, deprecations and an import report (WP-014, docs/import-formats.md § SKOS vocabulary).

Strict (Q27): every problem is collected and the whole file is rejected; only literals in web-link properties are dropped.
"""

from collections import defaultdict

from rdflib import RDF, BNode, URIRef
from rdflib.namespace import DCTERMS, OWL, SKOS

from core.schemas.skos import CONCEPT, CONCEPT_SCHEME, ConceptScheme
from core.services.importers.mapping import MAX_LISTED, MappedImport, RdfMapper
from core.services.importers.mapping_header import VANN

# Read by the importer itself (or derived, ADR-0011): neither stored as data nor reported as unknown.
HANDLED_CONCEPT = {RDF.type, SKOS.inScheme, SKOS.topConceptOf, SKOS.narrower, OWL.deprecated, DCTERMS.isReplacedBy}
HANDLED_SCHEME = {
    RDF.type,
    SKOS.hasTopConcept,
    VANN.preferredNamespaceUri,
    OWL.versionInfo,
    OWL.versionIRI,
    DCTERMS.rights,
}


class SkosMapper(RdfMapper):
    def map(self) -> MappedImport:
        scheme = self.single_subject(
            SKOS.ConceptScheme,
            "skos:ConceptScheme",
            missing_code="import.scheme_missing",
            several_code="import.scheme_several",
        )
        concepts = sorted(set(self.graph.subjects(RDF.type, SKOS.Concept)), key=str)
        for blank in [c for c in concepts if isinstance(c, BNode)][:MAX_LISTED]:
            self.fail("skos.concept_blank", f"{blank}: a concept needs an IRI", blank)
        self.elements = {c for c in concepts if isinstance(c, URIRef)}
        scheme_data = self.header(scheme, CONCEPT_SCHEME, ConceptScheme, HANDLED_SCHEME)
        items = [(CONCEPT, str(c), self.values(c, CONCEPT, HANDLED_CONCEPT)) for c in sorted(self.elements, key=str)]
        self._parents_from_narrower({lid: data for _, lid, data in items})
        for _, lid, data in items:
            if not data.get("prefLabel"):
                self.fail("skos.pref_label_missing", f"{lid}: no skos:prefLabel", URIRef(lid))
        deprecations = self.deprecations()
        version = self.version(scheme)
        version_iri = self.version_iri(scheme)
        if self.errors:
            raise self.rejected()
        namespace = self.detected_namespace(scheme)
        report = self._report(scheme, items, deprecations, version, namespace) | {"version_iri": version_iri}
        return MappedImport(
            str(scheme), scheme_data, items, deprecations, version, namespace, report, version_iri=version_iri
        )

    def _parents_from_narrower(self, data_by_id: dict[str, dict]) -> None:
        """A hierarchy given only as skos:narrower becomes broader; contradictions are errors."""
        parents: dict[str, set[str]] = defaultdict(set)
        for parent in self.elements:
            for child in self.graph.objects(parent, SKOS.narrower):
                if child in self.elements:
                    parents[str(child)].add(str(parent))
        for child, found in parents.items():
            stated = data_by_id[child].get("broader", {}).get("ref")
            if stated is None and len(found) == 1:
                data_by_id[child]["broader"] = {"ref": next(iter(found))}
            elif stated is None or found != {stated}:
                parents = sorted(found | ({stated} if stated else set()))
                self.fail(
                    "skos.several_parents",
                    f"{child}: more than one parent ({', '.join(parents)}); MVP allows one broader",
                    URIRef(child),
                    parents=len(parents),
                )

    def _report(self, scheme: URIRef, items, deprecations, version: str, namespace: str | None) -> dict:
        subjects = {s for s in self.graph.subjects() if isinstance(s, URIRef)} - self.elements - {scheme}
        return {
            "scheme": str(scheme),
            "concepts": len(items),
            "deprecated": len(deprecations),
            "version": version,
            "version_source": self.version_source,
            "detected_namespace": namespace,
            "license": self.license_report(scheme, "vocabulary"),
            **self.common_report(),
            "ignored_subjects": len(subjects),
        }
