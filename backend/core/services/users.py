"""Look up users by ORCID iD (stored by allauth as the ORCID social account uid)."""
from allauth.socialaccount.models import SocialAccount

from core.services.errors import NotFound


class UserDirectory:
    PROVIDER = "orcid"

    def by_orcid(self, orcid: str):
        account = SocialAccount.objects.select_related("user").filter(provider=self.PROVIDER, uid=orcid).first()
        if account is None:
            raise NotFound("No user with this ORCID iD. The person must log in to conserFAIRy once.")
        return account.user

    def orcids(self, users) -> dict[int, str]:
        rows = SocialAccount.objects.filter(provider=self.PROVIDER, user__in=users).values_list("user_id", "uid")
        return dict(rows)

    @staticmethod
    def display_name(user) -> str:
        return user.get_full_name() or user.get_username()

