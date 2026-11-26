"""File import endpoints (WP-014, WP-015). Logic lives in core.services.importers; every import (dry runs and editions
included) counts against the per-user throttle (WP-080 D2)."""

from django.conf import settings
from django.http import HttpRequest
from ninja import File, Form, Router, Status, UploadedFile
from ninja.security import SessionAuth

from core.api.projects import project_out
from core.api.throttles import IMPORTS
from core.schemas.imports import (
    EditionImportIn,
    EditionOut,
    ImportOut,
    OntologyImportIn,
    ProfileImportIn,
    VocabularyImportIn,
)
from core.services.projects import ProjectService
from core.services.importers.base import ProjectImportService
from core.services.importers.edition import EditionImportService
from core.services.importers.ontology import OntologyImportService
from core.services.importers.profile import ProfileImportService
from core.services.importers.rdf import RdfReader
from core.services.importers.vocabulary import VocabularyImportService

session = SessionAuth()
router = Router(tags=["imports"])


def _limit(file: UploadedFile) -> None:
    RdfReader.check_size(file.size, settings.UPLOAD_MAX_BYTES)  # before reading the file into memory


def _run(service: ProjectImportService, payload, file: UploadedFile):
    _limit(file)
    project, report = service.run(
        file.read(),
        file.name or "",
        payload.slug,
        payload.mode,
        getattr(payload, "namespace", None),
        payload.visibility,
        payload.dry_run,
        organisation=payload.organisation,
        addresses=getattr(payload, "addresses", None),
        codes=getattr(payload, "codes", None),
    )
    if project is None:
        return Status(200, {"project": None, "report": report})
    return Status(201, {"project": project_out(project, "owner", member=True), "report": report})


@router.post("/import/vocabulary", response={200: ImportOut, 201: ImportOut}, auth=session, throttle=IMPORTS)
def import_vocabulary(request: HttpRequest, payload: Form[VocabularyImportIn], file: File[UploadedFile]):
    """Any logged-in user may import; the creator becomes owner. `dry_run` returns the report only (200)."""
    return _run(VocabularyImportService(request.user), payload, file)


@router.post("/import/ontology", response={200: ImportOut, 201: ImportOut}, auth=session, throttle=IMPORTS)
def import_ontology(request: HttpRequest, payload: Form[OntologyImportIn], file: File[UploadedFile]):
    """Any logged-in user may import; the creator becomes owner. `dry_run` returns the report only (200)."""
    return _run(OntologyImportService(request.user), payload, file)


@router.post("/import/profile", response={200: ImportOut, 201: ImportOut}, auth=session, throttle=IMPORTS)
def import_profile(request: HttpRequest, payload: Form[ProfileImportIn], file: File[UploadedFile]):
    """A SHACL profile file; its ontology must be in the app and visible to the user (Q33). The creator becomes owner."""
    return _run(ProfileImportService(request.user), payload, file)


@router.post("/{slug}/import/edition", response=EditionOut, auth=session, throttle=IMPORTS)
def import_edition(request: HttpRequest, slug: str, payload: Form[EditionImportIn], file: File[UploadedFile]):
    """Owners of a frozen vocabulary or ontology upload its newer edition as a new release (WP-098); `dry_run` only reports."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_manage())
    _limit(file)
    report = EditionImportService(request.user).run(
        project, file.read(), file.name or "", payload.version, payload.dry_run
    )
    return {"report": report}
