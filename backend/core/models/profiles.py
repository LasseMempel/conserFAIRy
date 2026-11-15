"""Profiles (docs/domain-model.md § Profiles and records, ADR-0019). Fields and groups are validated by core.schemas.profiles."""

from django.db import models

from core.models.projects import Project
from core.models.releases import Release


class Profile(models.Model):
    project = models.OneToOneField(Project, on_delete=models.CASCADE, related_name="profile")
    ontology_release = models.ForeignKey(Release, on_delete=models.PROTECT, related_name="profiles")
    root_class = models.TextField()
    fields = models.JSONField(default=list)
    groups = models.JSONField(default=list, blank=True)
    derived_from = models.ForeignKey(
        Release, null=True, blank=True, on_delete=models.PROTECT, related_name="derived_profiles"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"profile:{self.project_id}"
