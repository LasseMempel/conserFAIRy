"""Profiles (docs/domain-model.md § Profiles and records, ADR-0019, ADR-0028). Class forms are validated by core.schemas.profiles."""

from django.db import models

from core.schemas.profiles import class_form

from core.models.projects import Project
from core.models.releases import Release


class Profile(models.Model):
    project = models.OneToOneField(Project, on_delete=models.CASCADE, related_name="profile")
    ontology_release = models.ForeignKey(Release, on_delete=models.PROTECT, related_name="profiles")
    class_forms = models.JSONField(default=list)
    default_class = models.TextField(null=True, blank=True)
    derived_from = models.ForeignKey(
        Release, null=True, blank=True, on_delete=models.PROTECT, related_name="derived_profiles"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def default_form(self) -> dict:
        """The class form of `default_class` (records use only this one until WP-148)."""
        return class_form({"class_forms": self.class_forms, "default_class": self.default_class})

    def __str__(self) -> str:
        return f"profile:{self.project_id}"
