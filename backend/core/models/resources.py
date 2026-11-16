"""Resources and their links (docs/domain-model.md § Resources and links, ADR-0015)."""

from django.conf import settings
from django.contrib.postgres.indexes import GinIndex, OpClass
from django.db import models
from django.db.models import TextField
from django.db.models.fields.json import KeyTransform
from django.db.models.functions import Cast, Lower

from core.models.projects import Project


def label_text(key: str):
    """A language map (`data.prefLabel`, `data.altLabel`) as one lowercase text value, trigram-indexed for the label search
    (WP-018). Queries must use exactly this expression (with `contains` on a lowercase term) for the index to apply."""
    return Lower(Cast(KeyTransform(key, "data"), TextField()))


class Resource(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active"
        DEPRECATED = "deprecated"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="resources")
    type = models.TextField()
    local_id = models.TextField(null=True, blank=True)
    data = models.JSONField(default=dict)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    # {"ref": local_id} | {"uri": absolute URI}; mirrored as a dcterms:isReplacedBy ResourceLink (ADR-0020).
    replaced_by = models.JSONField(null=True, blank=True)
    issues = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["project", "local_id"], name="unique_project_local_id")]
        indexes = [
            models.Index(fields=["project", "type"], name="resource_project_type"),
            GinIndex(OpClass(label_text("prefLabel"), name="gin_trgm_ops"), name="resource_preflabel_trgm"),
            GinIndex(OpClass(label_text("altLabel"), name="gin_trgm_ops"), name="resource_altlabel_trgm"),
        ]

    def __str__(self) -> str:
        return f"{self.project_id}:{self.local_id}"


class ResourceLink(models.Model):
    source = models.ForeignKey(Resource, on_delete=models.CASCADE, related_name="links_out")
    property = models.TextField()
    # RESTRICT: a referenced resource cannot be deleted alone, but a whole project can be.
    target = models.ForeignKey(Resource, null=True, blank=True, on_delete=models.RESTRICT, related_name="links_in")
    target_uri = models.TextField(blank=True)
    # The row of an inverse step `^P` of a record: the statement runs target → source (WP-155 D4).
    inverse = models.BooleanField(default=False)

    class Meta:
        indexes = [
            models.Index(fields=["target"], name="link_target"),
            models.Index(fields=["target_uri"], name="link_target_uri"),
            models.Index(fields=["source", "property"], name="link_source_property"),
        ]
