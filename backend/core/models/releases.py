"""Releases: immutable snapshots of a project (docs/domain-model.md § Resources and links, ADR-0004)."""

from django.conf import settings
from django.db import models

from core.models.projects import Project


class ImmutableRelease(Exception):
    pass


class Release(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="releases")
    version = models.CharField(max_length=50)
    snapshot = models.JSONField()
    # The file's owl:versionIRI of a foreign project's base release; platform version IRIs are computed (ADR-0025 B2).
    version_iri = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["project", "version"], name="unique_project_version")]
        ordering = ["created_at"]

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ImmutableRelease("Releases are immutable.")
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.project_id}:{self.version}"
