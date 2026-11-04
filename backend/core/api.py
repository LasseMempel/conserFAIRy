from ninja import NinjaAPI

from django.http import HttpRequest

api = NinjaAPI(title="conserFAIRy API")


@api.get("/health", auth=None)
def health(request: HttpRequest):
    return {"status": "ok"}
