"""Organisations and their memberships (docs/domain-model.md § Users and projects, ADR-0026)."""

from django.conf import settings
from django.db import models


class Organisation(models.Model):
    """Created only by `manage.py create_organisation` after a site admin checked it (ADR-0026 C2, C7)."""

    # Slug pattern, fixed at creation; reserved against project slugs (C8), checked by OrganisationService.
    segment = models.CharField(max_length=40, unique=True)
    name = models.JSONField(default=dict)
    # http(s) IRIs (ROR, Wikidata, …); each in at most one organisation, checked by OrganisationService (C1).
    identifiers = models.JSONField(default=list, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["segment"]

    def __str__(self) -> str:
        return self.segment


class OrganisationMembership(models.Model):
    class Role(models.TextChoices):
        ADMIN = "admin"
        MEMBER = "member"

    class Source(models.TextChoices):
        """Where the membership comes from (C3); permission checks never read it."""

        MANUAL = "manual"
        FEDERATION = "federation"

    organisation = models.ForeignKey(Organisation, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="organisation_memberships"
    )
    role = models.CharField(max_length=10, choices=Role.choices)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.MANUAL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["organisation", "user"], name="unique_organisation_member")]

    def __str__(self) -> str:
        return f"{self.organisation.segment}:{self.user_id}:{self.role}"
