"""Projects and memberships (docs/domain-model.md § Users and projects)."""

from django.conf import settings
from django.db import models


def default_languages() -> list[str]:
    return ["de", "en"]


class Project(models.Model):
    class Kind(models.TextChoices):
        VOCABULARY = "vocabulary"
        ONTOLOGY = "ontology"
        PROFILE = "profile"
        DOCUMENTATION = "documentation"

    class Origin(models.TextChoices):
        """Mode of the project, fixed at creation (ADR-0020)."""

        NEW = "new"
        FROZEN = "frozen"
        CONTINUED = "continued"
        REUSED = "reused"

    class Visibility(models.TextChoices):
        PRIVATE = "private"
        PUBLIC = "public"

    class Status(models.TextChoices):
        STAGING = "staging"
        DRAFT = "draft"
        RELEASED = "released"

    slug = models.CharField(max_length=40, unique=True)
    kind = models.CharField(max_length=20, choices=Kind.choices)
    origin = models.CharField(max_length=20, choices=Origin.choices, default=Origin.NEW)
    # Own or original base URI; None = conserFAIRy namespace (derived, UriBuilder).
    namespace = models.TextField(null=True, blank=True)
    # Kept concept scheme / ontology URI; None = derived from the namespace.
    uri = models.TextField(null=True, blank=True)
    title = models.JSONField(default=dict)
    description = models.JSONField(default=dict, blank=True)
    visibility = models.CharField(max_length=10, choices=Visibility.choices, default=Visibility.PRIVATE)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    languages = models.JSONField(default=default_languages)
    license = models.TextField(blank=True)
    provenance = models.JSONField(default=list, blank=True)
    rights_confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    rights_confirmed_at = models.DateTimeField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    revision = models.PositiveIntegerField(default=0)
    # Ontologies: the releases of other ontology projects this one builds on, at most one per project (ADR-0025 B3).
    imports = models.ManyToManyField("core.Release", blank=True, related_name="imported_by")
    import_report = models.JSONField(null=True, blank=True)
    binding_overrides = models.JSONField(default=dict, blank=True)
    # Documentation projects: the profile release their records follow (ADR-0019).
    pinned_profile_release = models.ForeignKey(
        "core.Release", null=True, blank=True, on_delete=models.PROTECT, related_name="pinned_by"
    )
    # Set at creation, never changed: its URIs live under the organisation's segment (ADR-0026 C4).
    organisation = models.ForeignKey(
        "core.Organisation", null=True, blank=True, on_delete=models.PROTECT, related_name="projects"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["slug"]

    def __str__(self) -> str:
        return self.slug


class Membership(models.Model):
    class Role(models.TextChoices):
        OWNER = "owner"
        EDITOR = "editor"
        CONTRIBUTOR = "contributor"
        VIEWER = "viewer"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=20, choices=Role.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["project", "user"], name="unique_project_member")]

    def __str__(self) -> str:
        return f"{self.project.slug}:{self.user_id}:{self.role}"
