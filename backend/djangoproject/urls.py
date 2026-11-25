from django.contrib import admin
from django.urls import include, path

from core.api import api
from core.api.resolver import resolve

urlpatterns = [
    path("admin/", admin.site.urls),
    # allauth URLs for OAuth provider callbacks
    path("accounts/", include("allauth.urls")),
    # allauth headless API for SPA authentication
    path("_allauth/", include("allauth.headless.urls")),
    # Application API
    path("api/", api.urls),
    # Public resolver of conserFAIRy URIs (WP-038): 303 to the app page or the RDF
    path("id/<path:rest>", resolve),
]
