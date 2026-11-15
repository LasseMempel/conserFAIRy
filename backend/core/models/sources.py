"""Vocabulary sources (docs/domain-model.md § Vocabulary sources, ADR-0008, Q29)."""

from django.conf import settings
from django.db import models

from core.models.projects import Project


class VocabularySource(models.Model):
    """A source the concept picker can search. `internal` sources belong to a vocabulary project and read title,
    scheme URI and visibility from it; remote kinds are code (adapters), their endpoints are rows added by site admins."""

    class Kind(models.TextChoices):
        INTERNAL = "internal"
        JSKOS = "jskos"
        SPARQL = "sparql"

    kind = models.CharField(max_length=20, choices=Kind.choices)
    title = models.JSONField(default=dict, blank=True)
    project = models.OneToOneField(Project, null=True, blank=True, on_delete=models.CASCADE, related_name="source")
    endpoint = models.TextField(null=True, blank=True)
    scheme_uri = models.TextField(null=True, blank=True)
    config = models.JSONField(default=dict, blank=True)
    license_info = models.JSONField(default=dict, blank=True)
    enabled = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(kind="internal", project__isnull=False)
                | (~models.Q(kind="internal") & models.Q(project__isnull=True)),
                name="source_project_iff_internal",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.kind}:{self.project_id or self.endpoint}"
