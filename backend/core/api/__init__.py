from django.http import HttpRequest
from ninja import NinjaAPI
from ninja.operation import Operation

from core.api.exports import router as exports_router
from core.api.imports import router as imports_router
from core.api.profiles import router as profiles_router
from core.api.projects import router as projects_router
from core.api.records import router as records_router
from core.api.releases import router as releases_router
from core.api.resources import registry_router
from core.api.resources import router as resources_router
from core.api.schemes import router as schemes_router
from core.api.sources import router as sources_router
from core.schemas.system import HealthOut
from core.services.errors import ServiceError

class ConserFairyAPI(NinjaAPI):
    def get_openapi_operation_id(self, operation: Operation) -> str:
        """The view function name: short, stable names in the generated TypeScript client (unique, see tests)."""
        return operation.view_func.__name__


api = ConserFairyAPI(title="conserFAIRy API")
api.add_router("/projects", imports_router)
api.add_router("/projects", projects_router)
api.add_router("/projects", resources_router)
api.add_router("/projects", schemes_router)
api.add_router("/projects", releases_router)
api.add_router("/projects", profiles_router)
api.add_router("/projects", records_router)
api.add_router("/projects", exports_router)
api.add_router("/registry", registry_router)
api.add_router("/sources", sources_router)


@api.exception_handler(ServiceError)
def service_error(request: HttpRequest, exc: ServiceError):
    body = {**exc.extra, "detail": exc.message, **({"errors": exc.errors} if exc.errors else {}),
            **({"field": exc.field} if exc.field else {})}
    return api.create_response(request, body, status=exc.status)


@api.get("/health", response=HealthOut, auth=None)
def health(request: HttpRequest):
    return {"status": "ok"}
