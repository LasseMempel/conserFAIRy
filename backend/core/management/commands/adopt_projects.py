"""Give seeded projects (no owner, Q4) an owner and an organisation, e.g. an example a person wants to edit on their own instance.
Seeds have no user, so they cannot take an organisation at creation (ProjectService.create, C6); this sets it afterwards."""

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import Membership, Organisation, Project
from core.permissions import OrganisationPermissions
from core.services.errors import ServiceError
from core.services.users import UserDirectory


class ProjectAdoption:
    """Makes one person the owner of the projects and moves them into an organisation that person administers."""

    def __init__(self, orcid: str, segment: str | None):
        self.user = UserDirectory().by_orcid(orcid)
        self.organisation = Organisation.objects.filter(segment=segment).first() if segment else None
        if segment and self.organisation is None:
            raise CommandError(f"Organisation {segment!r} does not exist.")
        if self.organisation and not OrganisationPermissions(self.user, self.organisation).can_manage():
            raise CommandError(f"{orcid} is no admin of {segment!r}.")

    def adopt(self, project: Project) -> None:
        Membership.objects.update_or_create(project=project, user=self.user, defaults={"role": Membership.Role.OWNER})
        if self.organisation is None or project.organisation_id == self.organisation.pk:
            return
        if project.organisation_id is not None:
            raise CommandError(f"{project.slug!r} belongs to another organisation.")
        if project.namespace is None and project.resources.exists():
            # a derived namespace contains the organisation segment (ADR-0026 C4): moving would change every address
            raise CommandError(f"{project.slug!r} already has entries; give its seed file the organisation instead.")
        project.organisation = self.organisation
        project.save(update_fields=["organisation"])


class Command(BaseCommand):
    help = "Make a person the owner of seeded projects and, with --organisation, put them into an organisation they administer."

    def add_arguments(self, parser):
        parser.add_argument("slugs", nargs="+")
        parser.add_argument("--owner", required=True, help="ORCID iD of the owner (must have logged in once)")
        parser.add_argument("--organisation", default=None, help="Segment of an organisation the owner administers")

    def handle(self, slugs: list[str], owner: str, organisation: str | None, **options):
        try:
            adoption = ProjectAdoption(owner, organisation)
        except ServiceError as exc:
            raise CommandError(exc.message) from None
        projects = {p.slug: p for p in Project.objects.filter(slug__in=slugs)}
        missing = [s for s in slugs if s not in projects]
        if missing:
            raise CommandError(f"No project {', '.join(map(repr, missing))}.")
        with transaction.atomic():
            for slug in slugs:
                adoption.adopt(projects[slug])
        where = f" in {organisation!r}" if organisation else ""
        self.stdout.write(f"{owner} owns {', '.join(slugs)}{where}.")
