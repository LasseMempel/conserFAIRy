"""File import endpoints (WP-014, WP-015). Logic lives in core.services.importers."""
from django.conf import settings
from django.http import HttpRequest
from ninja import File, Form, Router, Status, UploadedFile
from ninja.security import SessionAuth

from core.api.projects import project_out
from core.schemas.imports import ImportOut, OntologyImportIn, ProfileImportIn, VocabularyImportIn
from core.services.errors import TooLarge
from core.services.importers.base import ProjectImportService
from core.services.importers.ontology import OntologyImportService
from core.services.importers.profile import ProfileImportService
from core.services.importers.vocabulary import VocabularyImportService

session = SessionAuth()
router = Router(tags=["imports"])


def _run(service: ProjectImportService, payload, file: UploadedFile):
    if file.size > settings.UPLOAD_MAX_BYTES:  # before reading the file into memory
        raise TooLarge(f"The file is larger than {settings.UPLOAD_MAX_BYTES // (1024 * 1024)} MB.")
    project, report = service.run(file.read(), file.name or "", payload.slug, payload.mode, getattr(payload, "namespace", None),
                                  payload.visibility, payload.dry_run)
    if project is None:
        return Status(200, {"project": None, "report": report})
    return Status(201, {"project": project_out(project, "owner", member=True), "report": report})


@router.post("/import/vocabulary", response={200: ImportOut, 201: ImportOut}, auth=session)
def import_vocabulary(request: HttpRequest, payload: Form[VocabularyImportIn], file: File[UploadedFile]):
    """Any logged-in user may import; the creator becomes owner. `dry_run` returns the report only (200)."""
    return _run(VocabularyImportService(request.user), payload, file)


@router.post("/import/ontology", response={200: ImportOut, 201: ImportOut}, auth=session)
def import_ontology(request: HttpRequest, payload: Form[OntologyImportIn], file: File[UploadedFile]):
    """Any logged-in user may import; the creator becomes owner. `dry_run` returns the report only (200)."""
    return _run(OntologyImportService(request.user), payload, file)


@router.post("/import/profile", response={200: ImportOut, 201: ImportOut}, auth=session)
def import_profile(request: HttpRequest, payload: Form[ProfileImportIn], file: File[UploadedFile]):
    """A SHACL profile file; its ontology must be in the app and visible to the user (Q33). The creator becomes owner."""
    return _run(ProfileImportService(request.user), payload, file)
