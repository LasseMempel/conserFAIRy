"""Resource endpoints under /api/projects/{slug}/resources (WP-011). local_id is a query parameter (it may be a URI)."""
from django.http import HttpRequest, JsonResponse
from ninja import Query, Router, Status
from ninja.pagination import LimitOffsetPagination, paginate
from ninja.security import SessionAuth

from core.models import Resource
from core.schemas.fields import LANG_TAG, LocalId
from core.schemas.registry import compact, expand, registry
from core.schemas.resources import (
    DeprecateIn,
    PropertyOut,
    ResourceCreate,
    ResourceOut,
    ResourceUpdate,
    TreeNode,
)
from core.schemas.skos import BROADER
from core.services.errors import Invalid, NotFound
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.projects import ProjectService
from core.services.resources import ResourceService

session = SessionAuth()
router = Router(tags=["resources"])
registry_router = Router(tags=["registry"])
CONCEPT_CURIE = "skos:Concept"


def _project(request: HttpRequest, slug: str, write: bool = False):
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    if write:
        projects.require(perms.can_edit())
    return project


def _out(resource: Resource) -> dict:
    return {
        "local_id": resource.local_id, "uri": UriBuilder().resource_uri(resource),
        "type": compact(resource.type), "status": resource.status,
        "data": resource.data, "replaced_by": resource.replaced_by,
        "created_at": resource.created_at, "updated_at": resource.updated_at,
    }


def _label(labels: dict, lang: str) -> str | None:
    return labels.get(lang) or next(iter(labels.values()), None)


@router.get("/{slug}/resources", response=list[ResourceOut], auth=None)
@paginate(LimitOffsetPagination)
def list_resources(request: HttpRequest, slug: str, type: str | None = None, parent: str | None = None,
                   q: str | None = Query(None, max_length=200)):
    project = _project(request, slug)
    resources = Resource.objects.filter(project=project).select_related("project").order_by("local_id")
    if type:
        resources = resources.filter(type=expand(type))
    if parent:
        children = GraphService(BROADER).children(ResourceService(project).get(parent))
        resources = resources.filter(pk__in=children.values("pk"))
    if q:
        resources = resources.filter(data__prefLabel__icontains=q)
    return [_out(r) for r in resources]


def _hierarchy(type_curie: str) -> tuple[str, str, str]:
    """(type IRI, hierarchy property IRI, label field) of a type with a hierarchy; 422 otherwise."""
    try:
        prop = registry.hierarchy_property(type_curie)
    except KeyError:
        prop = None
    if prop is None:
        raise Invalid(f"No hierarchy for type {type_curie!r}.", ["Use skos:Concept, owl:Class, owl:ObjectProperty or owl:DatatypeProperty."])
    type_iri = expand(type_curie)
    return type_iri, expand(prop.iri), registry.label_property(type_iri)


@router.get("/{slug}/resources/tree", response={200: list[TreeNode], 304: None}, auth=None)
def resource_tree(request: HttpRequest, slug: str, lang: str = Query("de", pattern=LANG_TAG.pattern),
                  type: str = Query(CONCEPT_CURIE, max_length=200)):
    """All resources of a type with a hierarchy (`broader`, `subClassOf`, `subPropertyOf`) as flat nodes with their parent.
    A node with several parents inside the project appears once per parent."""
    project = _project(request, slug)
    type_iri, hierarchy, label_field = _hierarchy(type)
    etag = f'"{project.slug}-{project.revision}-{lang}-{compact(type_iri)}"'
    if request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    nodes = GraphService(hierarchy).project_tree(project, type_iri, label_field)
    body = [{"local_id": n["local_id"], "label": _label(n["labels"], lang), "parent": n["parent"], "status": n["status"]}
            for n in nodes]
    # Serialized directly: validating 50 000 rows against TreeNode would double the response time (spike WP-011).
    return JsonResponse(body, safe=False, headers={"ETag": etag})


@router.get("/{slug}/resources/item", response=ResourceOut, auth=None)
def get_resource(request: HttpRequest, slug: str, local_id: LocalId):
    return _out(ResourceService(_project(request, slug)).get(local_id))


@router.post("/{slug}/resources", response={201: ResourceOut}, auth=session)
def create_resource(request: HttpRequest, slug: str, payload: ResourceCreate):
    service = ResourceService(_project(request, slug, write=True), request.user)
    return Status(201, _out(service.create(payload.type, payload.local_id, payload.data)))


@router.put("/{slug}/resources/item", response=ResourceOut, auth=session)
def update_resource(request: HttpRequest, slug: str, local_id: LocalId, payload: ResourceUpdate):
    service = ResourceService(_project(request, slug, write=True), request.user)
    return _out(service.update(local_id, payload.data, payload.local_id))


@router.post("/{slug}/resources/item/deprecate", response=ResourceOut, auth=session)
def deprecate_resource(request: HttpRequest, slug: str, local_id: LocalId, payload: DeprecateIn):
    service = ResourceService(_project(request, slug, write=True), request.user)
    replaced_by = payload.replaced_by.model_dump(exclude_none=True) if payload.replaced_by else None
    return _out(service.deprecate(local_id, replaced_by))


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
