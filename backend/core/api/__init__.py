import math

from django.http import HttpRequest
from ninja import NinjaAPI
from ninja.errors import Throttled
from ninja.operation import Operation

from core.api.exports import router as exports_router
from core.api.graph import router as graph_router
from core.api.rdf import router as rdf_router
from core.api.imports import router as imports_router
from core.api.organisations import router as organisations_router
from core.api.profiles import router as profiles_router
from core.api.projects import router as projects_router
from core.api.records import router as records_router
from core.api.records import search_router as record_search_router
from core.api.releases import router as releases_router
from core.api.resources import registry_router
from core.api.resources import router as resources_router
from core.api.headers import router as headers_router
from core.api.reuse import router as reuse_router
from core.api.sources import router as sources_router
from core.schemas.system import HealthOut
from core.services.errors import ServiceError, TooManyRequests


class ConserFairyAPI(NinjaAPI):
    def get_openapi_operation_id(self, operation: Operation) -> str:
        """The view function name: short, stable names in the generated TypeScript client (unique, see tests)."""
        return operation.view_func.__name__


api = ConserFairyAPI(title="conserFAIRy API")
api.add_router("/projects", imports_router)
api.add_router("/projects", projects_router)
api.add_router("/projects", resources_router)
api.add_router("/projects", headers_router)
api.add_router("/projects", reuse_router)
api.add_router("/projects", releases_router)
api.add_router("/projects", profiles_router)
api.add_router("/projects", rdf_router)
api.add_router("/projects", graph_router)
api.add_router("/projects", exports_router)  # before records: `records/{path}/rdf` must win over `records/{path}`
api.add_router("/projects", records_router)
api.add_router("/records", record_search_router)
api.add_router("/organisations", organisations_router)
api.add_router("/registry", registry_router)
api.add_router("/sources", sources_router)


@api.exception_handler(ServiceError)
def service_error(request: HttpRequest, exc: ServiceError):
    return api.create_response(request, exc.body(), status=exc.status)


@api.exception_handler(Throttled)
def throttled(request: HttpRequest, exc: Throttled):
    """429 in the service-error shape (WP-080), with the wait in whole minutes for the UI and in seconds in `Retry-After`."""
    seconds = max(1, math.ceil(exc.wait or 60))
    minutes = math.ceil(seconds / 60)
    error = TooManyRequests(
        f"Too many requests; try again in {minutes} min.", code="throttle.too_many", params={"minutes": minutes}
    )
    response = service_error(request, error)
    response["Retry-After"] = str(seconds)
    return response


@api.get("/health", response=HealthOut, auth=None)
def health(request: HttpRequest):
    return {"status": "ok"}
