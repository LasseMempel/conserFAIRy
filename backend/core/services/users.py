"""Look up users by ORCID iD (User.orcid, kept in sync by users.adapters at every ORCID login)."""

from django.contrib.auth import get_user_model

from core.services.errors import NotFound


class UserDirectory:
    def by_orcid(self, orcid: str):
        user = get_user_model().objects.filter(orcid=orcid).first()
        if user is None:
            raise NotFound(
                "No user with this ORCID iD. The person must log in to conserFAIRy once.", code="member.unknown_orcid"
            )
        return user

    @staticmethod
    def orcids(users) -> dict[int, str]:
        return {user.pk: user.orcid for user in users if user.orcid}

    @staticmethod
    def display_name(user) -> str:
        return user.display_name or user.get_full_name() or user.get_username()
