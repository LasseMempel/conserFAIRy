from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from users.models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "display_name", "orcid", "email", "is_staff")
    search_fields = ("username", "display_name", "orcid", "email")
    fieldsets = (*BaseUserAdmin.fieldsets, ("ORCID", {"fields": ("orcid", "display_name")}))
