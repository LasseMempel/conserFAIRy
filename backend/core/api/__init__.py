from django.http import HttpRequest
from ninja import NinjaAPI

from core.api.projects import router as projects_router
from core.services.errors import ServiceError

api = NinjaAPI(title="conserFAIRy API")
api.add_router("/projects", projects_router)


@api.exception_handler(ServiceError)
def service_error(request: HttpRequest, exc: ServiceError):
    return api.create_response(request, {"detail": exc.message}, status=exc.status)


@api.get("/health", auth=None)
def health(request: HttpRequest):
    return {"status": "ok"}
