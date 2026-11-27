from django.http import HttpRequest
from ninja import Query, Router

from core.schemas.fields import LocalId
from core.schemas.graph import GraphOut
from core.services.graph import MAX_DEPTH
from core.services.neighbourhood import NeighbourhoodService
from core.services.projects import ProjectService

router = Router(tags=["graph"])


@router.get("/{slug}/graph", response=GraphOut, auth=None)
def entry_graph(
    request: HttpRequest,
    slug: str,
    local_id: LocalId | None = Query(
        None,
        alias="id",
        description="Local id of the entry (record notation, term, class, property); none: the whole project",
    ),
    depth: int = Query(
        1, ge=1, le=MAX_DEPTH, description="Rings around the entry (the walk ends when nothing new appears)"
    ),
):
    """The entries linked to and from one entry of a readable project, by one rule for every kind (WP-042); without `id` every
    active entry of the project and what it links to, unless that is more than the cap (`too_large`, WP-234)."""
    project, _ = ProjectService(request.user).get(slug)
    return NeighbourhoodService(request.user).of(project, local_id, depth)
