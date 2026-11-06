from django.contrib import admin

from core.models import Membership, Project


class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("slug", "kind", "origin", "visibility", "status", "updated_at")
    list_filter = ("kind", "visibility", "status")
    search_fields = ("slug",)
    inlines = [MembershipInline]
