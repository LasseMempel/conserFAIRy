"""Ontology RDF import in modes frozen/continued/reused (WP-015, ADR-0014, ADR-0020)."""

from typing import Literal

from django.contrib.auth.models import AnonymousUser
from rdflib import Graph

from core.models import Project, Release
from core.permissions import ProjectPermissions
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.services.errors import Invalid
from core.services.identifiers import UriBuilder, same_iri
from core.services.importers.base import ProjectImportService, element_items
from core.services.importers.mapping import MAX_LISTED, MappedImport
from core.services.importers.owl import OwlMapper
from core.services.releases import ReleaseService

Mode = Literal["frozen", "continued", "reused"]
PLATFORM_REFERENCE = (
    "These conserFAIRy web addresses are not in a published version you can read. Reuse builds on published "
    "versions only: ask the project to publish a version, or leave these elements out."
)


class OntologyImportService(ProjectImportService):
    kind = Project.Kind.ONTOLOGY
    label_field = "label"
    match_fields = {
        OWL_CLASS: "equivalentClass",
        OBJECT_PROPERTY: "equivalentProperty",
        DATATYPE_PROPERTY: "equivalentProperty",
    }

    def __init__(self, user=None):
        super().__init__(user)
        self.resolved: list[Release] = []

    def map(self, graph: Graph, mode: str) -> MappedImport:
        return OwlMapper(graph, release=mode != Project.Origin.REUSED).map()

    def prepare(self, result: MappedImport) -> None:
        """Resolve `owl:imports` into the report (`resolve`); reused platform elements reference a release too."""
        visible = self._visible()
        chosen = self.resolve(result.report["imports"], visible)
        if result.report["mode"] == Project.Origin.REUSED:
            self._reference_platform_elements(result, visible, chosen)
        self.resolved = list(chosen.values())

    def _visible(self):
        return ProjectPermissions.visible_projects(self.user or AnonymousUser()).filter(kind=Project.Kind.ONTOLOGY)

    def resolve(self, entries: list[dict], visible, instead: dict[str, str] | None = None) -> dict[int, Release]:
        """`owl:imports` entries → a release of an ontology project the user may see (never fetched; no existence leak), at most
        one release per project (ADR-0025 B3): a version IRI names that release; a project URI the latest release, unless a
        version IRI of the same project already chose one. No guessing (Q110): `instead` (seeds only) maps an import IRI that is not
        here (`…/cidoc-crm/7.1.2/`) to the ontology IRI whose latest release stands in for it (`other_version`). Updates the entries."""
        releases = list(
            Release.objects.filter(project__in=visible)
            .select_related("project")
            .order_by("project__slug", "created_at")
        )
        uris = UriBuilder()
        exact = {
            e["iri"]: next((r for r in releases if (v := uris.version_uri(r)) and same_iri(v, e["iri"])), None)
            for e in entries
        }
        chosen = {r.project_id: r for r in exact.values() if r is not None}
        for entry in entries:
            status, release = "resolved", exact[entry["iri"]] or self._latest(entry["iri"], releases, uris)
            if release is None and (stand_in := (instead or {}).get(entry["iri"])):
                status, release = "other_version", self._latest(stand_in, releases, uris)
            if release is None:
                continue
            release = chosen.setdefault(release.project_id, release)
            entry.update(status=status, project=release.project.slug, version=release.version)
        return chosen

    def link_imports(self, project: Project, iris: list[str], instead: dict[str, str] | None = None) -> list[Release]:
        """Resolve `owl:imports` IRIs of an imported ontology again, as `prepare` does (seeds whose target came later: CRMinf →
        CRMsci; `instead`: stand-ins the seed names, see `resolve`), and add the releases of projects it does not import yet;
        existing imports stay. The import report's entries for these IRIs say what they resolved to. Returns the added releases."""
        entries = [{"iri": iri, "status": "unresolved"} for iri in iris]
        chosen = self.resolve(entries, self._visible().exclude(pk=project.pk), instead)
        present = set(project.imports.values_list("project_id", flat=True))
        added = [release for project_id, release in chosen.items() if project_id not in present]
        project.imports.add(*added)
        if project.import_report and added:
            resolved = {e["iri"]: e for e in entries if e["status"] != "unresolved"}
            project.import_report["imports"] = [
                resolved.get(e["iri"], e) for e in project.import_report.get("imports", [])
            ]
            Project.objects.filter(pk=project.pk).update(import_report=project.import_report)
        return added

    @staticmethod
    def _reference_platform_elements(result: MappedImport, visible, chosen: dict[int, Release]) -> None:
        """Reused elements under BASE_URI are references to one release of the project that defines them (ADR-0025 B1, B3):
        the release `owl:imports` chose for that project, else its latest. Anything else is refused with the same message
        whether a private project holds the element or nobody does (no existence leak)."""
        uris = UriBuilder()
        wanted: dict[tuple[str | None, str], dict[str, str]] = {}  # (segment, slug) → local id → element URI
        refused = []
        for _, uri, _ in result.items:
            if not uris.is_platform_uri(uri):
                continue
            parsed = uris.parse(uri)
            if parsed is None:
                refused.append(uri)
            else:
                wanted.setdefault((parsed.segment, parsed.slug), {})[parsed.local_id] = uri
        candidates = visible.filter(slug__in={slug for _, slug in wanted}, namespace__isnull=True)
        defining = {
            (uris.segment_of(p), p.slug): p for p in candidates.select_related("organisation") if uris.is_platform(p)
        }
        for key, elements in wanted.items():
            project = defining.get(key)
            release = project and (chosen.get(project.pk) or ReleaseService.latest(project))
            released = (
                set(ReleaseService.local_ids(Release.objects.filter(pk=release.pk)).values_list("local_id", flat=True))
                if release
                else set()
            )
            refused += [uri for local_id, uri in elements.items() if local_id not in released]
            if release and not refused:
                chosen.setdefault(project.pk, release)
        if refused:
            raise Invalid(
                PLATFORM_REFERENCE, element_items(sorted(refused)[:MAX_LISTED]), code="import.platform_uris_unreleased"
            )

    @staticmethod
    def _latest(iri: str, releases: list[Release], uris: UriBuilder) -> Release | None:
        """The latest release of the first project (by slug) with that project URI."""
        matching = [r for r in releases if same_iri(uris.project_uri(r.project), iri)]
        return [r for r in matching if r.project_id == matching[0].project_id][-1] if matching else None

    def after_create(self, project: Project, result: MappedImport) -> None:
        project.imports.set(self.resolved)
