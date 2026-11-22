"""Create a verified organisation (WP-101, ADR-0026 C2, C7): the only way an organisation comes into being. Run again on an
existing segment with `--admin`, it adds that admin (D2); it never changes segment, name or identifiers."""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from pydantic import ValidationError

from core.models import Organisation
from core.schemas.organisations import OrganisationIn
from core.services.errors import ServiceError
from core.services.organisations import OrganisationService


class Command(BaseCommand):
    help = "Create an organisation a site admin has verified, or add an admin to an existing one."

    def add_arguments(self, parser):
        parser.add_argument("--segment", required=True, help="URI segment, e.g. leiza (slug pattern, fixed)")
        parser.add_argument("--name-de", help="German name (required when creating)")
        parser.add_argument("--name-en", help="English name (required when creating)")
        parser.add_argument("--identifier", action="append", default=[], help="ROR, Wikidata or other http(s) IRI")
        parser.add_argument("--admin", help="ORCID iD of an organisation admin (must have logged in once)")
        parser.add_argument("--verified-by", help="Username of the site admin who checked the organisation")

    def handle(self, *args, segment, name_de, name_en, identifier, admin, verified_by, **options):
        service = OrganisationService()
        try:
            existing = Organisation.objects.filter(segment=segment).first()
            if existing is not None:
                self._add_admin(service, existing, admin, name_de, name_en, identifier)
                return
            if not (name_de and name_en):
                raise CommandError("--name-de and --name-en are required to create an organisation.")
            data = OrganisationIn(segment=segment, name={"de": name_de, "en": name_en}, identifiers=identifier)
            organisation = service.create(data.model_dump(), self._site_admin(verified_by), admin)
        except ValidationError as exc:
            raise CommandError("; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())) from exc
        except ServiceError as exc:
            raise CommandError(exc.message) from exc
        self.stdout.write(f"Created organisation {organisation.segment}.")

    def _add_admin(self, service, organisation, admin, name_de, name_en, identifiers) -> None:
        if not admin:
            raise CommandError(
                f"The organisation {organisation.segment!r} already exists; pass --admin to add an admin."
            )
        names = {k: v for k, v in {"de": name_de, "en": name_en}.items() if v}
        if any(organisation.name.get(k) != v for k, v in names.items()) or (
            identifiers and identifiers != organisation.identifiers
        ):
            raise CommandError(
                "An existing organisation keeps its name and identifiers; this command only adds admins."
            )
        service.add_admin(organisation.segment, admin)
        self.stdout.write(f"{admin} is an admin of {organisation.segment}.")

    @staticmethod
    def _site_admin(username: str | None):
        if not username:
            return None
        user = get_user_model().objects.filter(username=username, is_superuser=True).first()
        if user is None:
            raise CommandError(f"No site admin with the username {username!r}.")
        return user
