"""Organisations and their members (WP-101, ADR-0026). Authorization via OrganisationPermissions only."""

from django.db import IntegrityError, transaction
from django.utils import timezone

from core.models import Organisation, OrganisationMembership, Project
from core.permissions import OrganisationPermissions
from core.services.errors import Conflict, Forbidden, NotFound
from core.services.fallback_owners import FallbackOwners
from core.services.users import UserDirectory

Role = OrganisationMembership.Role


class OrganisationService:
    """Public reads (C9) and the site-admin writes of `manage.py create_organisation` (C2, C7); the API never creates,
    renames or verifies an organisation."""

    def __init__(self, user=None):
        self.user = user
        self.directory = UserDirectory()

    @staticmethod
    def segment_taken(segment: str) -> bool:
        """Project slugs and organisation segments are reserved against each other (C8)."""
        return Organisation.objects.filter(segment=segment).exists()

    def all(self):
        return Organisation.objects.all()

    def get(self, segment: str) -> Organisation:
        organisation = Organisation.objects.filter(segment=segment).first()
        if organisation is None:
            raise NotFound("Organisation not found.", code="organisation.not_found")
        return organisation

    @staticmethod
    def public_projects(organisation: Organisation):
        """Public only, for everyone: membership does not make private projects visible (C9)."""
        return organisation.projects.filter(visibility=Project.Visibility.PUBLIC).order_by("slug")

    def permissions(self, organisation: Organisation) -> OrganisationPermissions:
        return OrganisationPermissions(self.user, organisation)

    @staticmethod
    def _check_identifiers(identifiers: list[str]) -> None:
        for iri in identifiers:
            if Organisation.objects.filter(identifiers__contains=[iri]).exists():
                raise Conflict(
                    f"The identifier {iri!r} already belongs to another organisation.",
                    field="identifiers",
                    code="organisation.identifier_taken",
                    params={"value": iri},
                )

    @transaction.atomic
    def create(self, data: dict, verified_by=None, admin_orcid: str | None = None) -> Organisation:
        """`data`: a validated `OrganisationIn`. The admin must have logged in once (ORCID iD known)."""
        segment, identifiers = data["segment"], list(dict.fromkeys(data["identifiers"]))
        admin = self.directory.by_orcid(admin_orcid) if admin_orcid else None
        if self.segment_taken(segment) or Project.objects.filter(slug=segment).exists():
            raise Conflict(
                f"The segment {segment!r} is already taken by an organisation or a project.",
                field="segment",
                code="organisation.segment_taken",
                params={"segment": segment},
            )
        self._check_identifiers(identifiers)
        try:
            with transaction.atomic():
                organisation = Organisation.objects.create(
                    segment=segment,
                    name=data["name"],
                    identifiers=identifiers,
                    verified_by=verified_by,
                    verified_at=timezone.now(),
                )
        except IntegrityError as exc:  # a concurrent run took the segment
            raise Conflict(f"The segment {segment!r} is already taken.", code="organisation.segment_taken") from exc
        if admin is not None:
            OrganisationMembership.objects.create(organisation=organisation, user=admin, role=Role.ADMIN)
        return organisation

    @transaction.atomic
    def add_admin(self, segment: str, orcid: str) -> OrganisationMembership:
        """Makes the person an admin of an existing organisation (WP-101 D2); a member is promoted."""
        organisation = Organisation.objects.select_for_update().get(pk=self.get(segment).pk)
        user = self.directory.by_orcid(orcid)
        membership, _ = OrganisationMembership.objects.update_or_create(
            organisation=organisation, user=user, defaults={"role": Role.ADMIN}
        )
        return membership


class OrganisationMembershipService:
    """Organisation admins manage members by ORCID iD, like project owners (C2); the last admin stays (C10)."""

    def __init__(self, user):
        self.organisations = OrganisationService(user)
        self.directory = UserDirectory()

    @staticmethod
    def require(allowed: bool) -> None:
        if not allowed:
            raise Forbidden("You do not have permission for this action.", code="organisation.forbidden")

    def list(self, segment: str) -> list[dict]:
        organisation = self.organisations.get(segment)
        self.require(self.organisations.permissions(organisation).can_view_members())
        memberships = list(organisation.memberships.select_related("user").order_by("user__username"))
        orcids = self.directory.orcids([m.user for m in memberships])
        return [
            {
                "orcid": orcids.get(m.user_id),
                "display_name": self.directory.display_name(m.user),
                "role": m.role,
                "source": m.source,
            }
            for m in memberships
        ]

    def _managed(self, segment: str) -> Organisation:
        """The organisation, locked: its membership changes run one after another (last-admin invariant)."""
        organisation = Organisation.objects.select_for_update().get(pk=self.organisations.get(segment).pk)
        # Checked after the lock: a concurrent request may just have demoted the actor.
        self.require(self.organisations.permissions(organisation).can_manage())
        return organisation

    def _membership(self, organisation: Organisation, orcid: str) -> OrganisationMembership:
        user = self.directory.by_orcid(orcid)
        membership = OrganisationMembership.objects.filter(organisation=organisation, user=user).first()
        if membership is None:
            raise NotFound("This person is not a member of the organisation.", code="organisation.member_not_found")
        return membership

    @staticmethod
    def _ensure_other_admin(organisation: Organisation, membership: OrganisationMembership) -> None:
        """Callers hold the organisation lock from _managed, so the count cannot change underneath."""
        admins = OrganisationMembership.objects.filter(organisation=organisation, role=Role.ADMIN)
        if membership.role == Role.ADMIN and not admins.exclude(pk=membership.pk).exists():
            raise Conflict("An organisation must keep at least one admin.", code="organisation.last_admin")

    @transaction.atomic
    def add(self, segment: str, orcid: str, role: str) -> OrganisationMembership:
        organisation = self._managed(segment)
        user = self.directory.by_orcid(orcid)
        membership, created = OrganisationMembership.objects.get_or_create(
            organisation=organisation,
            user=user,
            defaults={"role": role, "source": OrganisationMembership.Source.MANUAL},
        )
        if not created:
            raise Conflict("This person is already a member.", code="organisation.member_exists")
        return membership

    @transaction.atomic
    def change_role(self, segment: str, orcid: str, role: str) -> OrganisationMembership:
        organisation = self._managed(segment)
        membership = self._membership(organisation, orcid)
        if role != Role.ADMIN:
            self._ensure_other_admin(organisation, membership)
        membership.role = role
        membership.save(update_fields=["role", "updated_at"])
        return membership

    @transaction.atomic
    def remove(self, segment: str, orcid: str) -> None:
        """Project roles stay (C10); a project that loses its last member owner this way gets the admins as owners (C5)."""
        unlocked = self.organisations.get(segment)
        self.require(self.organisations.permissions(unlocked).can_manage())  # before taking any lock
        owned = FallbackOwners.lock_projects_owned_by(unlocked, self.directory.by_orcid(orcid))  # projects first
        organisation = self._managed(segment)
        membership = self._membership(organisation, orcid)
        self._ensure_other_admin(organisation, membership)
        membership.delete()
        for project in owned:
            FallbackOwners(project, organisation).ensure()
