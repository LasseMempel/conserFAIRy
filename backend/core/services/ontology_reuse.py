"""Building on releases of other ontologies in the app (WP-053, ADR-0020, ADR-0025 B1/B3).

Every editable ontology names one release per imported project in `Project.imports` and takes chosen classes and properties of it
as read-only copies: `local_id` = the element's full URI, outside the project's namespace, so ResourceService refuses edits and
deprecation of them (`_foreign`, ADR-0032). The copies keep the release they came from through the `imports` row (no extra field).
Authorization of the building project is done by the caller (core/api/reuse.py); the imported project must be readable by `user`,
else it is reported as missing.
"""

import copy

from django.db import transaction

from core.models import Project, Release, Resource
from core.permissions import ProjectPermissions
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.schemas.registry import registry
from core.services.errors import Conflict, Invalid, NotFound
from core.services.identifiers import UriBuilder
from core.services.importers.base import INSIDE_NAMESPACE, element_items
from core.services.importers.mapping import MAX_LISTED
from core.services.releases import ReleaseService
from core.services.resources import ResourceService

ELEMENT_TYPES = frozenset({OWL_CLASS, OBJECT_PROPERTY, DATATYPE_PROPERTY})


class OntologyReuseService:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.user = user if getattr(user, "is_authenticated", False) else None

    # --- lookups -------------------------------------------------------------
    def release(self, slug: str, version: str) -> Release:
        """A release of a project the caller can read; a missing and an unreadable project answer the same 404."""
        source = ProjectPermissions.visible_projects(self.user).filter(slug=slug).first()
        if source is None:
            raise NotFound("Project not found.", code="project.not_found")
        return ReleaseService.get(source, version)

    def imported(self, slug: str) -> Release:
        """The release this ontology builds on of project `slug`, if the caller can read that project."""
        release = ReleaseService(self.user).imported(self.project).filter(project__slug=slug).first()
        if release is None:
            raise NotFound("This ontology does not build on that project.", code="reuse.import_not_found")
        return release

    # --- guards --------------------------------------------------------------
    def _require_editable_ontology(self) -> None:
        """Every editable ontology may build on others, whatever its origin (ADR-0032 § 3); frozen ones are read-only."""
        if self.project.kind != Project.Kind.ONTOLOGY:
            raise Conflict("Only ontologies can build on others.", code="reuse.wrong_kind")
        if self.project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only.", code="reuse.read_only")

    def _lock(self) -> None:
        """Dependent writes take the project row first (ADR-0024 A4), so two adds or removes run one after another."""
        Project.objects.select_for_update().get(pk=self.project.pk)

    def _require_outside_namespace(self, uris: list[str]) -> None:
        """A copy keeps its URI; inside this project's namespace it would count as own and become editable under another
        model's URI (ADR-0025 B1, Q179)."""
        builder = UriBuilder()
        inside = sorted(uri for uri in uris if builder.owns(self.project, uri))
        if inside:
            raise Conflict(INSIDE_NAMESPACE, element_items(inside[:MAX_LISTED]), code="reuse.inside_namespace")

    def _require_imported(self, release: Release) -> None:
        if not self.project.imports.filter(pk=release.pk).exists():
            raise NotFound("This ontology does not build on that project.", code="reuse.import_not_found")

    # --- imports -------------------------------------------------------------
    @transaction.atomic
    def add_import(self, release: Release) -> Release:
        """Build on `release`: at most one release per imported project (ADR-0025 B3); the same release again is a no-op."""
        self._require_editable_ontology()
        if release.project.kind != Project.Kind.ONTOLOGY:
            raise Invalid("Only ontologies can be built on.", field="project", code="reuse.not_ontology")
        if release.project_id == self.project.pk:
            raise Invalid("An ontology cannot build on itself.", field="project", code="reuse.self")
        self._require_outside_namespace([ReleaseService.namespace(release)])
        self._lock()
        current = self.project.imports.filter(project=release.project).first()
        if current is not None and current.pk != release.pk:
            raise Conflict(
                "This ontology already builds on another version of that project.",
                field="version",
                code="reuse.import_exists",
                params={"version": current.version},
            )
        self.project.imports.add(release)
        return release

    @transaction.atomic
    def remove_import(self, release: Release) -> None:
        """Refused while copies taken from that release (and from no other import) remain."""
        self._require_editable_ontology()
        self._lock()
        self._require_imported(release)
        others = set()
        for other in self.project.imports.exclude(pk=release.pk):
            others |= ReleaseService.resources_by_uri(other).keys()
        own = ReleaseService.resources_by_uri(release).keys() - others
        remaining = Resource.objects.filter(project=self.project, local_id__in=own).count()
        if remaining:
            raise Conflict(
                "Remove the elements taken from this ontology first.",
                code="reuse.import_in_use",
                params={"count": remaining},
            )
        self.project.imports.remove(release)

    # --- elements ------------------------------------------------------------
    @transaction.atomic
    def add_elements(self, release: Release, uris: list[str]) -> list[Resource]:
        """Copy classes and properties of an imported release; a class brings its superclasses inside that release (D3).
        Elements already in the project are skipped. Returns the new copies."""
        self._require_editable_ontology()
        self._lock()
        self._require_imported(release)
        rows = ReleaseService.resources_by_uri(release)
        unknown = sorted({uri for uri in uris if uri not in rows or rows[uri]["type"] not in ELEMENT_TYPES})
        if unknown:
            raise Invalid(
                "These are not classes or properties of that version.",
                element_items(unknown[:MAX_LISTED]),
                field="uris",
                code="reuse.elements_unknown",
            )
        namespace = ReleaseService.namespace(release)
        wanted = self._with_superclasses(uris, rows, namespace)
        self._require_outside_namespace(wanted)
        present = set(
            Resource.objects.filter(project=self.project, local_id__in=wanted).values_list("local_id", flat=True)
        )
        new = [uri for uri in wanted if uri not in present]
        if not new:
            return []
        referenced = {target for uri in new for target in self._targets(rows[uri], namespace)}
        local = set(new) | set(
            Resource.objects.filter(project=self.project, local_id__in=referenced).values_list("local_id", flat=True)
        )
        items = [(rows[uri]["type"], uri, self._data(rows[uri], namespace, local)) for uri in new]
        deprecations = {
            uri: self._replacement(rows[uri], namespace)
            for uri in new
            if rows[uri]["status"] == Resource.Status.DEPRECATED
        }
        ResourceService(self.project, self.user).bulk_create(items, deprecations)
        return list(
            Resource.objects.filter(project=self.project, local_id__in=new)
            .select_related("project")
            .order_by("local_id")
        )

    @transaction.atomic
    def remove_element(self, release: Release, uri: str) -> None:
        """Remove a copy of that release; refused while resources of this project still point to it (D4, `resource.referenced`)."""
        self._require_editable_ontology()
        self._lock()
        self._require_imported(release)
        if uri not in ReleaseService.resources_by_uri(release):
            raise NotFound("Resource not found.", code="resource.not_found")
        ResourceService(self.project, self.user).delete(uri)

    # --- copying -------------------------------------------------------------
    @staticmethod
    def _full(value: dict, namespace: str) -> str:
        return ReleaseService.uri_in(namespace, value["ref"]) if "ref" in value else value["uri"]

    @classmethod
    def _refs(cls, row: dict, names: list[str] | None = None):
        """(property name, reference) of a snapshot row's references, optionally of the named properties only."""
        for prop in registry.ref_properties(row["type"]):
            if names is not None and prop.name not in names:
                continue
            values = row["data"].get(prop.name)
            for value in values if isinstance(values, list) else [values] if values else []:
                yield prop.name, value

    @classmethod
    def _targets(cls, row: dict, namespace: str) -> set[str]:
        return {cls._full(value, namespace) for _, value in cls._refs(row)}

    @classmethod
    def _with_superclasses(cls, uris: list[str], rows: dict[str, dict], namespace: str) -> list[str]:
        """The chosen elements plus every superclass of a chosen class inside the release, in a stable order."""
        found, pending = dict.fromkeys(uris), list(uris)
        while pending:
            row = rows[pending.pop()]
            if row["type"] != OWL_CLASS:
                continue
            for _, value in cls._refs(row, ["subClassOf"]):
                parent = cls._full(value, namespace)
                if parent in rows and rows[parent]["type"] == OWL_CLASS and parent not in found:
                    found[parent] = None
                    pending.append(parent)
        return list(found)

    @classmethod
    def _data(cls, row: dict, namespace: str, local: set[str]) -> dict:
        """The snapshot data with references by full URI: `{ref}` to elements in this project, `{uri}` to everything else."""
        data = copy.deepcopy(row["data"])
        for prop in registry.ref_properties(row["type"]):
            values = data.get(prop.name)
            if not values:
                continue
            mapped = [cls._ref(value, namespace, local) for value in (values if isinstance(values, list) else [values])]
            data[prop.name] = mapped if isinstance(values, list) else mapped[0]
        return data

    @classmethod
    def _ref(cls, value: dict, namespace: str, local: set[str]) -> dict:
        full = cls._full(value, namespace)
        return {"ref": full} if full in local else {"uri": full}

    @classmethod
    def _replacement(cls, row: dict, namespace: str) -> dict | None:
        replaced_by = row.get("replaced_by")
        return {"uri": cls._full(replaced_by, namespace)} if replaced_by else None
