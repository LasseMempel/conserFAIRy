"""The user (docs/domain-model.md § Users and projects). Created through the ORCID login only (WP-005, Q22)."""

from django.contrib.auth.models import AbstractUser
from django.db import models

ORCID_REGEX = r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]"


class User(AbstractUser):
    # Unique ORCID iD from the verified ORCID login; empty only for accounts made with createsuperuser.
    orcid = models.CharField(max_length=19, unique=True, null=True, blank=True)
    display_name = models.CharField(max_length=200, blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(orcid__regex=rf"^{ORCID_REGEX}$") | models.Q(orcid__isnull=True),
                name="user_orcid_format",
            ),
        ]

    def __str__(self) -> str:
        return self.display_name or self.get_username()
