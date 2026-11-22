"""Organisation admins as fallback owners of organisation projects (ADR-0026 C5, WP-102).

Organisation roles grant nothing in projects; only when an organisation project loses its last owner who is a member of the
organisation (that owner leaves the project or is removed from the organisation) do the organisation admins become ordinary
owners, in the same transaction. Lock order everywhere: the project row(s) first, then the organisation row.
"""

from django.db.models import QuerySet

from core.models import Membership, Organisation, OrganisationMembership, Project
from core.services.errors import Conflict

OWNER = Membership.Role.OWNER


class FallbackOwners:
    def __init__(self, project: Project, organisation: Organisation):
        self.project = project
        self.organisation = organisation

    @staticmethod
    def lock_organisation(project: Project) -> Organisation | None:
        """The project's organisation row, locked; callers already hold the project lock (lock order)."""
        if project.organisation_id is None:
            return None
        return Organisation.objects.select_for_update().get(pk=project.organisation_id)

    @staticmethod
    def lock_projects_owned_by(organisation: Organisation, user) -> list[Project]:
        """The organisation's projects the user owns, locked in pk order, before the organisation row is locked."""
        owned = Project.objects.filter(
            organisation=organisation, memberships__user=user, memberships__role=OWNER
        ).order_by("pk")
        return list(owned.select_for_update(of=("self",)))

    def is_member(self, user) -> bool:
        return OrganisationMembership.objects.filter(organisation=self.organisation, user=user).exists()

    def member_owners(self) -> QuerySet:
        """Owners of the project who are members (any role) of its organisation."""
        return Membership.objects.filter(
            project=self.project, role=OWNER, user__organisation_memberships__organisation=self.organisation
        )

    def ensure(self, leaving=None) -> None:
        """After an owner left the project or the organisation: without a member owner left, the organisation admins (except
        `leaving`, the person who just left the project) become owners. A project that would still have no owner at all keeps
        the last-owner rule."""
        if self.member_owners().exists():
            return
        admins = OrganisationMembership.objects.filter(
            organisation=self.organisation, role=OrganisationMembership.Role.ADMIN
        )
        if leaving is not None:
            admins = admins.exclude(user=leaving)
        for admin in admins:
            Membership.objects.update_or_create(project=self.project, user_id=admin.user_id, defaults={"role": OWNER})
        if not Membership.objects.filter(project=self.project, role=OWNER).exists():
            raise Conflict("A project must keep at least one owner.", code="member.last_owner")
