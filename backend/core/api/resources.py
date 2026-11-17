"""Resource endpoints under /api/projects/{slug}/resources (WP-011). local_id is a query parameter (it may be a URI)."""

from typing import Literal

from django.http import HttpRequest, JsonResponse
from ninja import Query, Router, Status
from ninja.pagination import LimitOffsetPagination, paginate
from ninja.security import SessionAuth

from core.schemas.connections import ConnectionsOut
from core.schemas.fields import LANG_TAG, LocalId
from core.schemas.registry import compact, expand, registry
from core.schemas.resources import (
    DeprecateIn,
    OntologyChecksOut,
    PropertyOut,
    ResourceCreate,
    ResourceOut,
    ResourceUpdate,
    TreeNode,
)
from core.schemas.skos import BROADER
from core.services.entry_connections import ConnectionsService
from core.services.errors import NotFound
from core.services.graph import GraphService
from core.services.ontology_checks import OntologyChecks
from core.services.projects import ProjectService
from core.services.resource_query import ResourceQuery
from core.services.resources import ResourceService

session = SessionAuth()
router = Router(tags=["resources"])
registry_router = Router(tags=["registry"])
CONCEPT_CURIE = "skos:Concept"
INVERSE_TYPES = {"owl:ObjectProperty", "owl:DatatypeProperty"}  # types with `inverseOf` (WP-133)


def _project(request: HttpRequest, slug: str, write: bool = False):
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    if write:
        projects.require(perms.can_edit())
    return project


_out = ResourceService.describe


def _label(labels: dict, lang: str) -> str | None:
    return labels.get(lang) or next(iter(labels.values()), None)


_NAME = r"^[A-Za-z][A-Za-z0-9_]*$"


@router.get("/{slug}/resources", response=list[ResourceOut], auth=None)
@paginate(LimitOffsetPagination)
def list_resources(
    request: HttpRequest,
    slug: str,
    type: str | None = Query(None, max_length=200),
    parent: LocalId | None = None,
    q: str | None = Query(None, max_length=200),
    sort: str | None = Query(None, max_length=200, pattern=r"^-?" + _NAME[1:]),
    lang: str = Query("de", pattern=LANG_TAG.pattern),
    missing: str | None = Query(None, max_length=200, pattern=_NAME),
    status: Literal["active", "deprecated"] | None = None,
    under: LocalId | None = None,
):
    """`sort`: `code` or a stored property of `type` (`-` descending; language maps by `lang`, else any language).
    `missing`: a property without a value. `under`: all entries below one (the entry excluded). `q`: label or code."""
    query = ResourceQuery(_project(request, slug), type)
    if parent:
        query.children_of(parent, BROADER)
    if under:
        query.under(under)
    if q:
        query.search(q)
    if status:
        query.status(status)
    if missing:
        query.missing(missing)
    if sort:
        query.sort(sort, lang)
    return query.page()


def _hierarchy(type_curie: str) -> tuple[str, str, str]:
    """(type IRI, hierarchy property IRI, label field) of a type with a hierarchy; 422 otherwise."""
    prop = ResourceQuery.hierarchy(type_curie)
    type_iri = expand(type_curie)
    return type_iri, expand(prop.iri), registry.label_property(type_iri)


@router.get("/{slug}/resources/tree", response={200: list[TreeNode], 304: None}, auth=None)
def resource_tree(
    request: HttpRequest,
    slug: str,
    lang: str = Query("de", pattern=LANG_TAG.pattern),
    type: str = Query(CONCEPT_CURIE, max_length=200),
):
    """All resources of a type with a hierarchy (`broader`, `subClassOf`, `subPropertyOf`) as flat nodes with their parent.
    A node with several parents inside the project appears once per parent."""
    project = _project(request, slug)
    type_iri, hierarchy, label_field = _hierarchy(type)
    etag = f'"{project.slug}-{project.revision}-{lang}-{compact(type_iri)}"'
    if request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    nodes = GraphService(hierarchy).project_tree(project, type_iri, label_field)
    body = [
        {"local_id": n["local_id"], "label": _label(n["labels"], lang), "parent": n["parent"], "status": n["status"]}
        for n in nodes
    ]
    # Serialized directly: validating 50 000 rows against TreeNode would double the response time (spike WP-011).
    return JsonResponse(body, safe=False, headers={"ETag": etag})


@router.get("/{slug}/ontology-checks", response={200: OntologyChecksOut, 304: None}, auth=None)
def ontology_checks(request: HttpRequest, slug: str):
    """Hints for an ontology built on CIDOC CRM (WP-144, ADR-0029 § 7). The ETag follows the revision, the built-on releases
    (adding one does not move the revision) and the caller (what they can read decides the chain)."""
    project = _project(request, slug)
    imports = "-".join(str(pk) for pk in sorted(project.imports.values_list("pk", flat=True)))
    etag = f'"{project.slug}-{project.revision}-{imports}-{request.user.pk or 0}"'
    if request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    checks = OntologyChecks(project, request.user)
    return JsonResponse({"active": checks.active, "items": checks.items()}, headers={"ETag": etag})


@router.get("/{slug}/resources/item", response=ResourceOut, auth=None)
def get_resource(request: HttpRequest, slug: str, local_id: LocalId):
    resource = ResourceService(_project(request, slug)).get(local_id)
    inverse = (
        GraphService.inverse_of(resource) if compact(resource.type) in INVERSE_TYPES else None
    )  # records: user classes
    return _out(resource) | {"inverse": inverse}


@router.get("/{slug}/resources/item/connections", response=ConnectionsOut, auth=None)
def resource_connections(request: HttpRequest, slug: str, local_id: LocalId):
    """Entries of other readable projects that link to this term, class or property, by relation (WP-140)."""
    return ConnectionsService(request.user).of(ResourceService(_project(request, slug)).get(local_id))


@router.post("/{slug}/resources", response={201: ResourceOut}, auth=session)
def create_resource(request: HttpRequest, slug: str, payload: ResourceCreate):
    service = ResourceService(_project(request, slug, write=True), request.user)
    return Status(201, _out(service.create(payload.type, payload.local_id, payload.data)))


@router.put("/{slug}/resources/item", response=ResourceOut, auth=session)
def update_resource(request: HttpRequest, slug: str, local_id: LocalId, payload: ResourceUpdate):
    service = ResourceService(_project(request, slug, write=True), request.user)
    return _out(
        service.update(local_id, payload.data, payload.local_id, base=payload.updated_at, type_iri=payload.type)
    )


@router.post("/{slug}/resources/item/deprecate", response=ResourceOut, auth=session)
def deprecate_resource(request: HttpRequest, slug: str, local_id: LocalId, payload: DeprecateIn):
    service = ResourceService(_project(request, slug, write=True), request.user)
    replaced_by = payload.replaced_by.model_dump(exclude_none=True) if payload.replaced_by else None
    return _out(service.deprecate(local_id, replaced_by, base=payload.updated_at))


@router.delete("/{slug}/resources/item", response={204: None}, auth=session)
def delete_resource(request: HttpRequest, slug: str, local_id: LocalId):
    ResourceService(_project(request, slug, write=True), request.user).delete(local_id)
    return Status(204, None)


@registry_router.get("/{type}", response=list[PropertyOut], auth=None)
def registry_properties(request: HttpRequest, type: str):
    try:
        properties = registry.properties(type)
    except KeyError:
        raise NotFound(f"Unknown type {type!r}.") from None
    return [{**p.__dict__, "csv_header": p.csv_header} for p in properties]
