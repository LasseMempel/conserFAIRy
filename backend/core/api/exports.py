"""RDF export and SHACL report of documentation records (WP-025). Read permission as the record list; logic in
core.services.record_export. `format=ttl|jsonld` for RDF; reports are JSON, or the raw `sh:ValidationReport` with `format=ttl`.
Open to anonymous visitors of public projects (open data, WP-080 D3), throttled for them; the project-wide report and export are
cached per project state, always after the permission check in `_service`."""

from typing import Literal

from django.http import HttpRequest, HttpResponse
from ninja import Path, Router

from core.api.throttles import ANONYMOUS_EXPORTS
from core.schemas.records import ShaclReportOut
from core.schemas.releases import VERSION_PATTERN
from core.services.exporters.output import FORMATS, RdfOutput
from core.services.exporters.records import RecordRdfWriter
from core.services.projects import ProjectService
from core.services.identifiers import NOTATION_PATTERN
from core.services.record_export import RecordExportService

router = Router(tags=["exports"])
RdfFormat = Literal["ttl", "jsonld"]
NOTATION = Path(..., pattern=NOTATION_PATTERN, description="Notation of the record")


def _service(request: HttpRequest, slug: str) -> RecordExportService:
    project, _ = ProjectService(request.user).get(slug)
    return RecordExportService(project, request.user)


def download(body: str, fmt: str, *parts: str) -> HttpResponse:
    """A download named `slug[-id|-version].ext` (`RdfOutput.file_name`)."""
    return HttpResponse(
        body,
        content_type=f"{FORMATS[fmt].content_type}; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{RdfOutput.file_name(fmt, *parts)}"'},
    )


def _report_body(writer: RecordRdfWriter, fmt: str) -> dict | str:
    report = RecordExportService.shacl(writer)
    if fmt == "ttl":
        return report.graph.serialize(format="turtle")
    return {"conforms": report.conforms, "results": report.results}


def _report(body: dict | str):
    return HttpResponse(body, content_type="text/turtle; charset=utf-8") if isinstance(body, str) else body


@router.get("/{slug}/records/{record_id}/export", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def export_record(request: HttpRequest, slug: str, record_id: str = NOTATION, format: RdfFormat = "ttl"):
    body = _service(request, slug).record(record_id).serialize(format)
    return download(body, format, slug, record_id)


@router.get("/{slug}/export", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def export_records(request: HttpRequest, slug: str, format: RdfFormat = "ttl"):
    """All records of the project as they are now."""
    service = _service(request, slug)
    return download(service.cached("export", format, lambda: service.all().serialize(format)), format, slug)


@router.get("/{slug}/releases/{version}/export", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def export_release(
    request: HttpRequest,
    slug: str,
    version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$"),
    format: RdfFormat = "ttl",
):
    """The records of a documentation release, exactly as released."""
    return download(_service(request, slug).release(version).serialize(format), format, slug, version)


@router.get("/{slug}/records/{record_id}/shacl", auth=None, response=ShaclReportOut, throttle=ANONYMOUS_EXPORTS)
def record_shacl(request: HttpRequest, slug: str, record_id: str = NOTATION, format: Literal["json", "ttl"] = "json"):
    return _report(_report_body(_service(request, slug).record(record_id), format))


@router.get("/{slug}/shacl", auth=None, response=ShaclReportOut, throttle=ANONYMOUS_EXPORTS)
def records_shacl(request: HttpRequest, slug: str, format: Literal["json", "ttl"] = "json"):
    service = _service(request, slug)
    return _report(service.cached("shacl", format, lambda: _report_body(service.all(), format)))
