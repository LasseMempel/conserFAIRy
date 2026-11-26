from django.http import HttpRequest
from ninja import Query, Router

from core.schemas.fields import LocalId
from core.schemas.graph import GraphOut
from core.services.neighbourhood import MAX_DEPTH, NeighbourhoodService
from core.services.projects import ProjectService

router = Router(tags=["graph"])


@router.get("/{slug}/graph", response=GraphOut, auth=None)
def entry_graph(
    request: HttpRequest,
    slug: str,
    local_id: LocalId = Query(
        ..., alias="id", description="Local id of the entry (record notation, term, class, property)"
    ),
    depth: int = Query(1, ge=1, le=MAX_DEPTH, description="Rings around the entry"),
):
    """The entries linked to and from one entry of a readable project, by one rule for every kind (WP-042)."""
    project, _ = ProjectService(request.user).get(slug)
    return NeighbourhoodService(request.user).of(project, local_id, depth)
