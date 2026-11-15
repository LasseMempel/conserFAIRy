from django.contrib import admin
from django.urls import include, path

from core.api import api

urlpatterns = [
    path("admin/", admin.site.urls),
    # allauth URLs for OAuth provider callbacks
    path("accounts/", include("allauth.urls")),
    # allauth headless API for SPA authentication
    path("_allauth/", include("allauth.headless.urls")),
    # Application API
    path("api/", api.urls),
]
