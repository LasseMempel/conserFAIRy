from django.http import HttpRequest
from ninja import NinjaAPI

from core.api.projects import router as projects_router
from core.api.resources import registry_router
from core.api.resources import router as resources_router
from core.services.errors import ServiceError

api = NinjaAPI(title="conserFAIRy API")
api.add_router("/projects", projects_router)
api.add_router("/projects", resources_router)
api.add_router("/registry", registry_router)


@api.exception_handler(ServiceError)
def service_error(request: HttpRequest, exc: ServiceError):
    body = {"detail": exc.message, **({"errors": exc.errors} if exc.errors else {})}
    return api.create_response(request, body, status=exc.status)


@api.get("/health", auth=None)
def health(request: HttpRequest):
    return {"status": "ok"}
