"""RDF export and SHACL report of documentation records (WP-025). Read permission as the record list; logic in
core.services.record_export. `format=ttl|jsonld` for RDF; reports are JSON, or the raw `sh:ValidationReport` with `format=ttl`."""
import uuid
from typing import Literal

from django.http import HttpRequest, HttpResponse
from ninja import Path, Router

from core.schemas.records import ShaclReportOut
from core.schemas.releases import VERSION_PATTERN
from core.services.exporters.records import FORMATS, RecordRdfWriter
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService

router = Router(tags=["exports"])
RdfFormat = Literal["ttl", "jsonld"]


def _service(request: HttpRequest, slug: str) -> RecordExportService:
    project, _ = ProjectService(request.user).get(slug)
    return RecordExportService(project, request.user)


def _download(writer: RecordRdfWriter, fmt: str, name: str) -> HttpResponse:
    _, content_type, extension = FORMATS[fmt]
    # name is built from validated slugs, UUIDs and versions only, so it needs no further encoding.
    return HttpResponse(writer.serialize(fmt), content_type=f"{content_type}; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{name}.{extension}"'})


def _report(writer: RecordRdfWriter, fmt: str | None):
    report = RecordExportService.shacl(writer)
    if fmt == "ttl":
        return HttpResponse(report.graph.serialize(format="turtle"), content_type="text/turtle; charset=utf-8")
    return {"conforms": report.conforms, "results": report.results}


@router.get("/{slug}/records/{record_id}/export", auth=None, response={200: None})
def export_record(request: HttpRequest, slug: str, record_id: uuid.UUID, format: RdfFormat = "ttl"):
    return _download(_service(request, slug).record(str(record_id)), format, f"{slug}-{record_id}")


@router.get("/{slug}/export", auth=None, response={200: None})
def export_records(request: HttpRequest, slug: str, format: RdfFormat = "ttl"):
    """All records of the project as they are now."""
    return _download(_service(request, slug).all(), format, slug)


@router.get("/{slug}/releases/{version}/export", auth=None, response={200: None})
def export_release(request: HttpRequest, slug: str, version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$"),
                   format: RdfFormat = "ttl"):
    """The records of a documentation release, exactly as released."""
    return _download(_service(request, slug).release(version), format, f"{slug}-{version}")


@router.get("/{slug}/records/{record_id}/shacl", auth=None, response=ShaclReportOut)
def record_shacl(request: HttpRequest, slug: str, record_id: uuid.UUID, format: Literal["json", "ttl"] = "json"):
    return _report(_service(request, slug).record(str(record_id)), format)


@router.get("/{slug}/shacl", auth=None, response=ShaclReportOut)
def records_shacl(request: HttpRequest, slug: str, format: Literal["json", "ttl"] = "json"):
    return _report(_service(request, slug).all(), format)
