"""Keeps User.orcid and User.display_name in sync with the ORCID login (WP-005) and exposes them to the SPA (WP-004)."""
import dataclasses
import re
from typing import Optional

from allauth.core.exceptions import ImmediateHttpResponse
from allauth.headless.adapter import DefaultHeadlessAdapter
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.http import HttpResponseForbidden

from users.models import ORCID_REGEX


def _value(record: dict, *path: str) -> str:
    node = record
    for key in path:
        node = node.get(key) if isinstance(node, dict) else None
    return node.strip() if isinstance(node, str) else ""


def orcid_name(record: dict) -> str:
    """Given + family name from the ORCID record, else the credit name; empty when the name is private."""
    given = _value(record, "person", "name", "given-names", "value")
    family = _value(record, "person", "name", "family-name", "value")
    return " ".join(part for part in (given, family) if part) or _value(record, "person", "name", "credit-name", "value")


class OrcidSocialAccountAdapter(DefaultSocialAccountAdapter):
    """The ORCID iD is taken only from the verified social login (its uid), never from request data."""

    @staticmethod
    def _sync(user, sociallogin) -> list[str]:
        uid = sociallogin.account.uid
        if sociallogin.account.provider != "orcid" or not re.fullmatch(ORCID_REGEX, uid or "", re.ASCII):
            raise ImmediateHttpResponse(HttpResponseForbidden("Login is only possible with a valid ORCID iD."))
        changed = []
        if user.orcid != uid:
            user.orcid = uid
            changed.append("orcid")
        name = orcid_name(sociallogin.account.extra_data or {})[:200]
        if name and user.display_name != name:
            user.display_name = name
            changed.append("display_name")
        return changed

    def populate_user(self, request, sociallogin, data):
        """New user (signup)."""
        user = super().populate_user(request, sociallogin, data)
        self._sync(user, sociallogin)
        return user

    def pre_social_login(self, request, sociallogin):
        """Every login of an existing user: the name on ORCID may have changed."""
        super().pre_social_login(request, sociallogin)
        if sociallogin.is_existing:
            user = sociallogin.user
            changed = self._sync(user, sociallogin)
            if changed:
                user.save(update_fields=changed)


def user_display(user) -> str:
    """ACCOUNT_USER_DISPLAY: the ORCID name, else the username."""
    return str(user)


class HeadlessAdapter(DefaultHeadlessAdapter):
    """Adds the ORCID iD to allauth's user payload; the dataclass keeps the OpenAPI spec (and the generated client) in sync."""

    def get_user_dataclass(self):
        orcid = dataclasses.field(default=None, metadata={"description": "The ORCID iD.", "example": "0000-0002-1825-0097"})
        # typing.Optional (not `str | None`): allauth's spec builder recognizes it as an optional field.
        return dataclasses.make_dataclass("User", [("orcid", Optional[str], orcid)],  # noqa: UP045
                                          bases=(super().get_user_dataclass(),))

    def user_as_dataclass(self, user):
        return dataclasses.replace(super().user_as_dataclass(user), orcid=getattr(user, "orcid", None))
