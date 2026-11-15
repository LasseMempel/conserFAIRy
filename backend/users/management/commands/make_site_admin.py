"""Make the account of an ORCID iD a site admin, or take it back (WP-107, Q3, Q4).

Site admins are Django superusers with staff access. The account must exist, i.e. the person signed in once with ORCID; only an
exact, valid ORCID iD selects it. Revoking never removes the last active superuser, so the instance cannot be locked out.
"""

import re

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from users.models import ORCID_REGEX


class Command(BaseCommand):
    help = "Make the account with this ORCID iD a site admin (superuser + staff); --revoke takes it back."

    def add_arguments(self, parser):
        parser.add_argument("orcid", help="ORCID iD, e.g. 0000-0002-1825-0097")
        parser.add_argument("--revoke", action="store_true", help="Take site admin rights away instead.")

    def handle(self, *args, orcid: str, revoke: bool, **options):
        if not re.fullmatch(ORCID_REGEX, orcid):
            raise CommandError("Not an ORCID iD: expected 0000-0000-0000-0000 (the last character may be X).")
        users = get_user_model().objects
        with transaction.atomic():
            # Lock every superuser row, so two revokes at once cannot remove the last two.
            list(users.select_for_update().filter(is_superuser=True))
            user = users.select_for_update().filter(orcid=orcid).first()
            if user is None:
                raise CommandError(
                    f"No account has the ORCID iD {orcid} yet: the person must sign in once with ORCID first."
                )
            if revoke:
                self._revoke(users, user)
            else:
                self._promote(user)

    def _promote(self, user) -> None:
        if user.is_superuser and user.is_staff:
            self.stdout.write(f"{user.orcid} is already a site admin; nothing changed.")
            return
        user.is_superuser = user.is_staff = True
        user.save(update_fields=["is_superuser", "is_staff"])
        self.stdout.write(self.style.SUCCESS(f"{user.orcid} ({user}) is now a site admin."))

    def _revoke(self, users, user) -> None:
        if not user.is_superuser and not user.is_staff:
            self.stdout.write(f"{user.orcid} is not a site admin; nothing changed.")
            return
        others = users.filter(is_superuser=True, is_active=True).exclude(pk=user.pk)
        if user.is_superuser and not others.exists():
            raise CommandError(f"{user.orcid} is the last site admin; make another one first (or use createsuperuser).")
        user.is_superuser = user.is_staff = False
        user.save(update_fields=["is_superuser", "is_staff"])
        self.stdout.write(self.style.SUCCESS(f"{user.orcid} ({user}) is no longer a site admin."))
