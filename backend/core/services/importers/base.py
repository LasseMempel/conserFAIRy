"""Shared import use case (WP-014, WP-015, ADR-0020): mapped file → project + resources + import report (+ base release)."""

from datetime import UTC, datetime

from django.db import transaction
from pydantic import TypeAdapter, ValidationError
from rdflib import Graph

from core.models import Project
from core.schemas.projects import Namespace
from core.services.errors import Conflict, ErrorItem, Invalid
from core.services.identifiers import UriBuilder, is_absolute_uri
from core.services.importers.addresses import AddressMove
from core.services.importers.mapping import MAX_LISTED, MappedImport
from core.services.importers.rdf import RdfReader
from core.services.profile_tree import local_name
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.headers import ProjectHeaderService
from core.services.uri_overlaps import UriOverlapService

MAX_LANGUAGES = 20
PLATFORM_KEPT = (
    "These web addresses belong to conserFAIRy and are defined by the project that published them. To bring in a newer "
    'edition, publish a new version of that project; to build on it, import the file as "reused".'
)
INSIDE_NAMESPACE = (
    "These elements come from another data model but lie inside this project's namespace, so they would count as its own. "
    "Choose a namespace that does not contain them."
)
ADDRESSES_MODE = "Only own work that is continued can choose its addresses (file or conserFAIRy)."
ADDRESSES_MISSING = "Choose whether the entries keep the file's addresses or get conserFAIRy addresses."
CODES_MODE = "Only entries that get conserFAIRy addresses can drop the file's codes."


def element_items(uris: list[str]) -> list[ErrorItem]:
    """A list of element IRIs as items: the IRI is the text (technical details), its last segment the plain `label`."""
    return [ErrorItem(uri, "import.element", {"label": local_name(uri) or uri}) for uri in uris]


class DryRun(Exception):
    """Rolls back a complete import so a dry run reports exactly what a real import would do."""


class ProjectImportService:
    """Subclasses set `kind` and `label_field` and implement `map`; hooks: `prepare`, `after_create`. `match_fields` (stored type →
    match field) lets a continued import move to conserFAIRy addresses (WP-219); without it the import refuses `addresses`."""

    kind: str
    label_field: str
    match_fields: dict[str, str] = {}

    def __init__(self, user=None):
        self.user = user
        self.moves = False  # set by `choose_addresses`: own entries get conserFAIRy addresses
        self.file_codes = True  # set by `choose_addresses`: moved entries keep the file's codes (Q183)

    # --- hooks -------------------------------------------------------------------
    def map(self, graph: Graph, mode: str) -> MappedImport:
        raise NotImplementedError

    def prepare(self, result: MappedImport) -> None:
        """Called before anything is stored (e.g. resolve owl:imports into the report)."""

    def after_create(self, project: Project, result: MappedImport) -> None:
        """Called inside the transaction after the resources are stored."""

    # --- use case ----------------------------------------------------------------
    def run(
        self,
        content: bytes,
        filename: str,
        slug: str,
        mode: str,
        namespace: str | None = None,
        visibility: str = "private",
        dry_run: bool = False,
        license: str | None = None,
        organisation: str | None = None,
        addresses: str | None = None,
        codes: str | None = None,
    ) -> tuple[Project | None, dict]:
        """license: used when the file states none (seeds whose licence is known from elsewhere, WP-120); organisation: the
        segment the new project belongs to (members only, `ProjectService.create`); addresses: `file` | `conserfairy`, required
        with mode `continued` where `match_fields` exist, refused otherwise (WP-219); codes: `file` (default) | `conserfairy`,
        only with `addresses=conserfairy` (WP-225)."""
        self.choose_addresses(mode, addresses, codes)
        result = self.map(RdfReader().read(content, filename), mode)
        result.report["mode"] = mode
        if license and "license" not in result.header:
            result.header["license"] = license
            result.report["license"]["found"] = license
        if Project.objects.filter(slug=slug).exists():
            raise Conflict(
                f"Slug {slug!r} is already taken.", field="slug", code="project.slug_taken", params={"slug": slug}
            )
        namespace = self._namespace(result, mode, namespace)
        if self.moves:  # the file's namespace says which entries are own; the project lives at conserFAIRy addresses
            AddressMove(self.match_fields, self.file_codes).apply(result, namespace)
            namespace = None
        self.refuse_platform_uris(result, mode)
        self.prepare(result)
        data = self._project_data(result, slug, mode, namespace, visibility)
        self.refuse_kept_inside(result, mode, data["namespace"])
        warnings = self._overlaps(result, mode, data["namespace"])
        try:
            with transaction.atomic():
                project = ProjectService(self.user).create({**data, "organisation": organisation})
                self._store(project, result)
                self.after_create(project, result)
                if mode != Project.Origin.REUSED:  # reused work is a draft of a new work (ADR-0020)
                    ReleaseService(self.user).create_base(project, result.version, result.version_iri)
                if dry_run:
                    raise DryRun
        except DryRun:
            return None, {**result.report, "warnings": warnings}
        return project, {**result.report, "warnings": warnings}

    def _store(self, project: Project, result: MappedImport) -> None:
        """The entries; the report gets the file's codes (`FileCodes`) when the file gives any, and each moved entry its `file_code`."""
        resources = ResourceService(project, self.user)
        resources.bulk_create(result.items, result.deprecations)
        if not resources.codes:
            return
        result.report["codes"] = resources.codes
        stored = dict(project.resources.filter(data__has_key="notation").values_list("local_id", "data__notation"))
        for move in result.report.get("addresses", []):
            if move["notation"] in stored:
                move["file_code"] = stored[move["notation"]]
        Project.objects.filter(pk=project.pk).update(import_report=result.report)

    def choose_addresses(self, mode: str, addresses: str | None, codes: str | None = None) -> None:
        movable = bool(self.match_fields) and mode == Project.Origin.CONTINUED
        if addresses is not None and not movable:
            raise Invalid(ADDRESSES_MODE, field="addresses", code="import.addresses_mode")
        if addresses is None and movable:
            raise Invalid(ADDRESSES_MISSING, field="addresses", code="import.addresses_missing")
        self.moves = addresses == "conserfairy"
        if codes is not None and not self.moves:
            raise Invalid(CODES_MODE, field="codes", code="import.codes_mode")
        self.file_codes = codes != "conserfairy"

    def kept_uris(self, result: MappedImport, mode: str) -> list[str]:
        """URIs the new project would define: scheme/ontology/profile URI and version IRI (not after a move to conserFAIRy
        addresses), plus the element URIs unless the mode mints new ones or only references them (reused, ADR-0020; reused
        ontology elements: `OntologyImportService`). Moved entries have notations here; their old URIs are only matches."""
        if mode == Project.Origin.REUSED:
            return []
        own = [] if self.moves else [result.source_uri, *([result.version_iri] if result.version_iri else [])]
        return [*own, *(local_id for _, local_id, _ in result.items)]

    def refuse_platform_uris(self, result: MappedImport, mode: str) -> None:
        """A conserFAIRy URI is defined by one project only (ADR-0025 B1); the message names no project (no existence leak)."""
        uris = UriBuilder()
        kept = [uri for uri in self.kept_uris(result, mode) if uris.is_platform_uri(uri)]
        if kept:
            raise Invalid(PLATFORM_KEPT, element_items(kept[:MAX_LISTED]), code="import.platform_uris_kept")

    @staticmethod
    def refuse_kept_inside(result: MappedImport, mode: str, namespace: str | None) -> None:
        """Reused elements keep their URIs as foreign copies; inside the own namespace they would count as own (Q179)."""
        if mode != Project.Origin.REUSED or not namespace:
            return
        inside = sorted(uri for _, uri, _ in result.items if is_absolute_uri(uri) and uri.startswith(namespace))
        if inside:
            raise Invalid(
                INSIDE_NAMESPACE, element_items(inside[:MAX_LISTED]), field="namespace", code="reuse.inside_namespace"
            )

    def _overlaps(self, result: MappedImport, mode: str, namespace: str | None) -> list[dict]:
        """Readable projects that already use the file's URIs (WP-072): returned with the report, never stored in
        `import_report`, which other readers of the new project see (they may not be able to read those projects).
        Reused ontologies keep element URIs on purpose; their project URI is new (ADR-0020)."""
        reused = mode == Project.Origin.REUSED
        overlaps = UriOverlapService(self.user).overlaps(
            uri=None if reused or self.moves else result.source_uri,
            namespace=namespace,
            element_uris=() if reused else [local_id for _, local_id, _ in result.items],
        )
        return [{"code": "uri_overlap", **entry} for entry in overlaps]

    def _namespace(self, result: MappedImport, mode: str, given: str | None) -> str | None:
        """frozen: none (mints nothing); continued: confirmed or detected original namespace; reused: own or conserFAIRy (None)."""
        if mode == Project.Origin.FROZEN:
            return None
        namespace = given or (result.detected_namespace if mode == Project.Origin.CONTINUED else None)
        if namespace is None and mode == Project.Origin.CONTINUED:
            raise Invalid(
                "No namespace found.",
                [
                    ErrorItem(
                        "Give the namespace for new elements (ends with '/' or '#', other schemes than http(s) also ':').",
                        "import.namespace_hint",
                    )
                ],
                field="namespace",
                code="import.namespace_missing",
            )
        if namespace is None:
            return None
        try:
            return TypeAdapter(Namespace).validate_python(namespace)
        except ValidationError as exc:
            items = [
                ErrorItem(e["msg"], item.code, item.params)
                for e, item in zip(exc.errors(), ErrorItem.from_validation(exc))
            ]
            raise Invalid("Invalid namespace.", items, field="namespace", code="import.namespace_invalid") from None

    def languages(self, result: MappedImport) -> list[str]:
        found = sorted({lang for _, _, d in result.items for lang in d.get(self.label_field, {}) if lang != "und"})
        return found[:MAX_LANGUAGES] or ["de", "en"]

    @staticmethod
    def provenance(result: MappedImport, title: str) -> dict:
        """The provenance entry of one imported file (ADR-0009); an edition appends one (WP-098)."""
        publisher = "; ".join(agent["name"] for agent in result.header.get("publisher", []))
        return {
            "source_uri": result.source_uri,
            "title": title,
            "license": result.report["license"]["found"],
            "attribution": publisher,
            "retrieved_at": datetime.now(UTC).isoformat(),
        }

    def _project_data(self, result: MappedImport, slug: str, mode: str, namespace: str | None, visibility: str) -> dict:
        fields = ProjectHeaderService.project_fields(result.header)
        provenance = self.provenance(result, next(iter(fields["title"].values()), slug))
        return {
            "slug": slug,
            "kind": self.kind,
            "origin": mode,
            "namespace": namespace,
            "visibility": visibility,
            # reused or moved: the project gets a new URI (derived from the namespace); otherwise the file's IRI is kept
            "uri": None if mode == Project.Origin.REUSED or self.moves else result.source_uri,
            "languages": self.languages(result),
            "provenance": [provenance],
            "import_report": result.report,
            **fields,
        }
