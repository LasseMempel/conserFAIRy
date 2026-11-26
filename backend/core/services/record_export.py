"""Record export and SHACL report (WP-025, ADR-0010): RDF of one record, of all records, or of a release snapshot, and its
validation against the shapes of the profile release the records follow. A Violation never blocks anything; the report is computed
on demand and never stored (D4), only cached (`cached`, WP-080). Authorization by the caller (read permission, core/api/exports.py)."""

from collections.abc import Callable
from dataclasses import dataclass

from pyshacl import validate
from rdflib import RDF, BNode, Graph, URIRef
from rdflib.namespace import SH

from core.models import Project, Release, Resource
from core.services.errors import Conflict, NotFound
from core.services.exporters.output import ExportCache
from core.services.exporters.records import RecordRdfWriter
from core.services.exporters.shacl import ProfileSource, ShaclProfileWriter
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.importers.shacl_fields import CFY
from core.services.profile_tree import back_step
from core.services.record_values import escape_key
from core.services.records import RecordService
from core.services.releases import ReleaseService

SEVERITY = {SH.Violation: "violation", SH.Warning: "warning", SH.Info: "info"}
RANK = ("violation", "warning", "info")


@dataclass
class ShaclReport:
    conforms: bool
    results: list[dict]
    graph: Graph


class RecordExportService:
    def __init__(self, project: Project, user=None):
        self.records = RecordService(project, user)  # 404 for projects without records
        self.project = project

    # --- cache -------------------------------------------------------------------------------------
    def cache_key(self, kind: str, fmt: str) -> str:
        """Every input of the project-wide export and report: records (`revision`, bumped by every record write and re-pin), the
        pinned profile release (immutable), the project's metadata in the header (`updated_at`) and its URI (namespace, prefix)."""
        p = self.project
        return ExportCache.key(
            "record-export",
            p.pk,
            p.slug,
            p.revision,
            p.pinned_profile_release_id,
            p.updated_at.isoformat(),
            UriBuilder().project_uri(p),
            kind,
            fmt,
        )

    def cached(self, kind: str, fmt: str, build: Callable[[], object]):
        """`build()` once per key (`ExportCache`); the service was built from `ProjectService.get` (read permission)."""
        return ExportCache.get_or_set(self.cache_key(kind, fmt), build)

    # --- graphs ------------------------------------------------------------------------------------
    def record(self, record_id: str) -> RecordRdfWriter:
        record = self.records.get(record_id)
        writer = RecordRdfWriter(self.project, self.records.profile().release)
        subject = writer.add(record.local_id, record.data, record.type, record.status, record.replaced_by)
        writer.header([subject])
        self._linked(writer, record, subject)
        return writer

    @staticmethod
    def _linked(writer: RecordRdfWriter, record: Resource, subject: URIRef) -> None:
        """The back references of the record's linked lists (stored in the children, ADR-0028 § 5), so that the list's
        property shape sees them (WP-142); the children are typed but not described, as the targets of references are."""
        tree = writer.trees.get(record.type)
        for f in tree.lists.values() if tree else []:
            prop, inverse = back_step(f)
            for child in GraphService.linked(record, prop, inverse, f.get("target_class")).only("local_id", "type"):
                uri = writer.record_uri(child.local_id)
                writer.graph.add((uri, RDF.type, URIRef(child.type)))
                writer.graph.add((subject, URIRef(prop), uri) if inverse else (uri, URIRef(prop), subject))

    def all(self) -> RecordRdfWriter:
        writer = RecordRdfWriter(self.project, self.records.profile().release)
        rows = (
            Resource.objects.filter(project=self.project)
            .order_by("local_id")
            .values_list("local_id", "data", "type", "status", "replaced_by")
        )
        writer.header([writer.add(*row) for row in rows])
        return writer

    def release(self, version: str, only: str | None = None) -> RecordRdfWriter:
        """The records exactly as released, with the profile release pinned at that time (WP-025 task 5); `only`: one record's
        snapshot row (WP-212, Q153), 404 when the release has none."""
        release = ReleaseService.get(self.project, version)
        rows = [row for row in release.snapshot["resources"] if only is None or row["local_id"] == only]
        if only is not None and not rows:
            raise NotFound("Record not found.", code="record.not_found")
        pinned = release.snapshot.get("pinned_profile")
        profile = ReleaseService.by_ref(pinned)
        if not profile:
            raise Conflict(
                "This release does not record a pinned profile release; it cannot be exported as RDF.",
                code="release.no_pinned_profile",
            )
        writer = RecordRdfWriter(self.project, profile)
        writer.header(
            [
                writer.add(row["local_id"], row["data"], row["type"], row.get("status"), row.get("replaced_by"))
                for row in rows
            ],
            version=release.version,
        )
        return writer

    # --- SHACL -------------------------------------------------------------------------------------
    @staticmethod
    def shapes(release: Release) -> Graph:
        """The profile's shapes for record validation: only the root shape keeps `sh:targetClass`. Section shapes are reached through
        `sh:node` from their parent; their target classes would also validate *referenced* things (an `Objekt` a record points to)
        as if they were inline parts of this record, although their data lives elsewhere."""
        return RecordExportService.for_records(
            Graph().parse(data=ShaclProfileWriter(ProfileSource.of_release(release)).write(), format="turtle")
        )

    @staticmethod
    def for_records(shapes: Graph) -> Graph:
        """A profile's shapes file (`cfy:rootShape`s) prepared for record validation, as `shapes` explains."""
        roots = set(shapes.objects(None, CFY.rootShape))
        for shape, cls in list(shapes.subject_objects(SH.targetClass)):
            if shape not in roots:
                shapes.remove((shape, SH.targetClass, cls))
        for value, root in list(shapes.subject_objects(SH.node)):  # a related record is validated as itself (WP-142)
            if root in roots:
                shapes.remove((value, SH.node, root))
        return shapes

    @staticmethod
    def targeted(shapes: Graph, writer: RecordRdfWriter) -> Graph:
        """WP-148: each root shape validates the records of its class in this graph (`sh:targetNode`), not every node of the class:
        a referenced record, or a thing named only by its identifier, is typed here but documented elsewhere."""
        for shape, cls in list(shapes.subject_objects(SH.targetClass)):
            shapes.remove((shape, SH.targetClass, cls))
            for subject in (s for s, type_iri in writer.records.items() if type_iri == str(cls)):
                shapes.add((shape, SH.targetNode, subject))
        return shapes

    @staticmethod
    def shacl(writer: RecordRdfWriter) -> ShaclReport:
        shapes = RecordExportService.targeted(RecordExportService.shapes(writer.profile_release), writer)
        _, report, _ = validate(
            writer.graph, shacl_graph=shapes, inference="none", allow_warnings=True, abort_on_first=False
        )
        results = [
            RecordExportService._result(writer, report, shapes, node)
            for node in report.subjects(RDF.type, SH.ValidationResult)
        ]
        results.sort(key=lambda r: (r["record"] or "", r["pointer"] or "", r["severity"], r["message"]))
        return ShaclReport(all(r["severity"] != "violation" for r in results), results, report)

    @staticmethod
    def _severity(report: Graph, node) -> str:
        """A `sh:node` result carries the severity of the outer shape; its `sh:detail` results say what is wrong (Q169)."""
        details = list(report.objects(node, SH.detail))
        if not details:
            return SEVERITY.get(report.value(node, SH.resultSeverity), "violation")
        return min((RecordExportService._severity(report, d) for d in details), key=RANK.index)

    @staticmethod
    def _result(writer: RecordRdfWriter, report: Graph, shapes: Graph, node) -> dict:
        focus = report.value(node, SH.focusNode)
        path = report.value(node, SH.resultPath)
        inverse = isinstance(path, BNode) and report.value(path, SH.inversePath) is not None
        prop = report.value(path, SH.inversePath) if inverse else path
        origin = writer.origins.get(focus)
        pointer = None
        if origin is not None:
            pointer = origin.pointer
            # siblings may share the property (qualified steps): the source shape's qualified class tells them apart
            source = report.value(node, SH.sourceShape)
            value_shape = shapes.value(source, SH.qualifiedValueShape) if source is not None else None
            qualified = shapes.value(value_shape, SH["class"]) if value_shape is not None else None
            lists = origin.lists.ordered() if origin.lists is not None else []
            candidates = [
                c
                for c in origin.node.ordered() + lists
                if c.step["property"] == str(prop) and bool(c.step.get("inverse")) == inverse
            ]
            child = next((c for c in candidates if qualified is None or c.step.get("class") == str(qualified)), None)
            if child is not None:
                pointer = f"{origin.pointer}/{escape_key(child.key)}"
        return {
            "record": origin.record if origin else None,
            "pointer": pointer,
            "severity": RecordExportService._severity(report, node),
            "message": str(report.value(node, SH.resultMessage) or ""),
            "path": str(prop) if prop is not None else None,
            "focus": str(focus) if isinstance(focus, URIRef) else None,
        }
