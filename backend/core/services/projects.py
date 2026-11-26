"""Project and membership use cases (WP-010). Authorization via ProjectPermissions only."""

from django.db import IntegrityError, transaction
from django.db.models import Prefetch

from core.models import Membership, Organisation, Project, Resource
from core.permissions import ProjectPermissions
from core.services.errors import Conflict, Forbidden, Invalid, NotFound
from core.services.fallback_owners import FallbackOwners
from core.services.graph import GraphService
from core.services.identifiers import KEPT_URI, UriBuilder
from core.services.organisations import OrganisationService
from core.services.sources.service import VocabularySourceService
from core.services.users import UserDirectory

Role = Membership.Role
URI_FIELDS = ("namespace", "uri")
OWNER_MEMBERSHIPS = Membership.objects.filter(role=Role.OWNER).select_related("user").order_by("created_at", "pk")


class ProjectService:
    def __init__(self, user):
        self.user = user

    def permissions(self, project: Project) -> ProjectPermissions:
        return ProjectPermissions(self.user, project)

    def get(self, slug: str) -> tuple[Project, ProjectPermissions]:
        """A project the user may view; private projects of others are reported as missing (no existence leak)."""
        project = Project.objects.filter(slug=slug).select_related("organisation").first()
        perms = self.permissions(project) if project else None
        if perms is None or not perms.can_view():
            raise NotFound("Project not found.", code="project.not_found")
        return project, perms

    def require(self, allowed: bool) -> None:
        if not allowed:
            raise Forbidden("You do not have permission for this action.", code="project.forbidden")

    @staticmethod
    def owners(project: Project) -> list[dict]:
        """Who a personal project belongs to (WP-211): its owners, earliest first, without empty names; none for an
        organisation project, which is named by its organisation. Uses the list's prefetch when there is one."""
        if project.organisation_id:
            return []
        memberships = getattr(project, "owner_memberships", None)
        if memberships is None:
            memberships = OWNER_MEMBERSHIPS.filter(project=project)
        return [
            {"name": m.user.display_name.strip(), "orcid": m.user.orcid or None}
            for m in memberships
            if m.user.display_name.strip()
        ]

    def list(self, kind: str | None = None):
        projects = ProjectPermissions.visible_projects(self.user).select_related("organisation")
        projects = projects.prefetch_related(Prefetch("memberships", OWNER_MEMBERSHIPS, to_attr="owner_memberships"))
        return projects.filter(kind=kind) if kind else projects

    @staticmethod
    def _clear_empty_uris(data: dict) -> dict:
        """ "" in namespace/uri means "not stored" (the derived conserFAIRy value applies)."""
        return {**data, **{f: None for f in URI_FIELDS if f in data and not data[f]}}

    @staticmethod
    def _require_uri(namespace: str | None, uri: str | None) -> None:
        """A namespace ending with `:` derives no project address (`tag:example.org,2026` is no `tag:` address), so the project
        keeps the file's or a typed one (WP-224 D1)."""
        if namespace and namespace.endswith(":") and not uri:
            raise Invalid(
                "A namespace ending with ':' needs the project's own address.", field="uri", code="project.uri_required"
            )

    @staticmethod
    def _check_uri_change(project: Project, changes: dict) -> None:
        """Q24: namespace and uri change only until the first release; the namespace also not once minted URIs exist, nor
        when it would move a kept URI between own and foreign (WP-206 D3, Q179, ADR-0032 § 2)."""
        changed = [f for f in URI_FIELDS if f in changes and changes[f] != getattr(project, f)]
        if changed and project.status == Project.Status.RELEASED:
            raise Conflict(
                "The namespace and project URI cannot change after the first release.", code="project.uri_fixed"
            )
        minted = Resource.objects.filter(project=project, local_id__isnull=False).exclude(KEPT_URI)
        if "namespace" in changed and minted.exists():
            raise Conflict(
                "The namespace cannot change once the project has resources with minted URIs.",
                field="namespace",
                code="project.namespace_fixed",
            )
        if "namespace" in changed and ProjectService._changes_owner(project, changes["namespace"]):
            raise Conflict(
                "The namespace cannot change: kept entries would turn read-only, or taken ones editable.",
                field="namespace",
                code="project.namespace_fixed",
            )

    @staticmethod
    def _changes_owner(project: Project, namespace: str | None) -> bool:
        """A kept URI that the new namespace (None: the conserFAIRy namespace) would turn from own to foreign, or a taken
        foreign one it would turn own (Q179)."""
        uris = UriBuilder()
        current = uris.project_namespace(project)
        new = namespace or uris.conserfairy_namespace(project)
        kept = Resource.objects.filter(KEPT_URI, project=project).values_list("local_id", flat=True)
        return any(uris.is_own(current, local_id) != uris.is_own(new, local_id) for local_id in kept)

    @staticmethod
    def _slug_taken(slug: str) -> Conflict:
        return Conflict(
            f"Slug {slug!r} is already taken.", field="slug", code="project.slug_taken", params={"slug": slug}
        )

    def _organisation(self, segment: str | None) -> Organisation | None:
        """The organisation a new project belongs to (ADR-0026 C4); only its members create projects in it (C6)."""
        if not segment:
            return None
        organisations = OrganisationService(self.user)
        organisation = organisations.get(segment)
        if not organisations.permissions(organisation).can_create_projects():
            raise Forbidden(
                "Only members of the organisation can create projects in it.",
                field="organisation",
                code="organisation.not_member",
                params={"segment": segment},
            )
        return organisation

    @transaction.atomic
    def create(self, data: dict) -> Project:
        """`builds_on` ([{project, version}], ontologies only, WP-053 D1): created with those imports; the origin stays `new`
        (WP-206 D2), since building on others no longer depends on it (ADR-0032 § 3).
        `organisation`: the segment of the organisation the project belongs to, fixed from now on."""
        data = self._clear_empty_uris(data)
        self._require_uri(data.get("namespace"), data.get("uri"))
        data["organisation"] = self._organisation(data.pop("organisation", None))
        builds_on = data.pop("builds_on", None) or []
        if builds_on and data.get("kind") != Project.Kind.ONTOLOGY:
            raise Invalid(
                "Only ontologies can build on other ontologies.", field="builds_on", code="project.builds_on_kind"
            )
        if OrganisationService.segment_taken(data["slug"]):  # reserved against each other (ADR-0026 C8)
            raise Invalid(
                f"Slug {data['slug']!r} is reserved.",
                field="slug",
                code="project.slug_reserved",
                params={"slug": data["slug"]},
            )
        try:
            with transaction.atomic():
                project = Project.objects.create(**data)
        except IntegrityError as exc:
            raise self._slug_taken(data["slug"]) from exc
        if getattr(self.user, "is_authenticated", False):  # seed commands create projects without an owner (Q4)
            Membership.objects.create(project=project, user=self.user, role=Role.OWNER)
        VocabularySourceService.ensure_internal(project)
        from core.services.ontology_reuse import OntologyReuseService  # imports ProjectService through the importers

        reuse = OntologyReuseService(project, self.user)
        for entry in builds_on:
            reuse.add_import(reuse.release(entry["project"], entry["version"]))
        return project

    @transaction.atomic
    def update(self, slug: str, changes: dict) -> Project:
        """Takes the project row first (ADR-0024 A4): the URI checks see every take, mint and release committed before."""
        project, perms = self.get(slug)
        self.require(perms.can_manage())
        project = Project.objects.select_for_update().get(pk=project.pk)
        changes = self._clear_empty_uris(changes)
        self._check_uri_change(project, changes)
        self._require_uri(changes.get("namespace", project.namespace), changes.get("uri", project.uri))
        if "slug" in changes:
            raise Invalid(
                "The short name is fixed when the project is created.", field="slug", code="project.slug_fixed"
            )
        for field, value in changes.items():
            setattr(project, field, value)
        project.save()
        return project

    @transaction.atomic
    def delete(self, slug: str) -> None:
        project, perms = self.get(slug)
        self.require(perms.can_delete())
        if project.status == Project.Status.RELEASED:
            raise Conflict(
                "A released project cannot be deleted; deprecate its resources instead.", code="project.released"
            )
        GraphService.detach_foreign_links(project)  # links from other projects never block a delete (WP-072 D9)
        project.delete()


class MembershipService:
    def __init__(self, user):
        self.projects = ProjectService(user)
        self.directory = UserDirectory()

    def list(self, slug: str) -> list[dict]:
        project, _ = self.projects.get(slug)
        memberships = list(project.memberships.select_related("user").order_by("user__username"))
        orcids = self.directory.orcids([m.user for m in memberships])
        return [
            {"orcid": orcids.get(m.user_id), "display_name": self.directory.display_name(m.user), "role": m.role}
            for m in memberships
        ]

    def _managed_project(self, slug: str) -> Project:
        """The project, locked: membership changes of one project run one after another (last-owner invariant)."""
        project, _ = self.projects.get(slug)
        project = Project.objects.select_for_update().get(pk=project.pk)
        # Checked after the lock: a concurrent request may just have demoted the actor.
        self.projects.require(self.projects.permissions(project).can_manage())
        return project

    def _membership(self, project: Project, orcid: str) -> Membership:
        user = self.directory.by_orcid(orcid)
        membership = Membership.objects.filter(project=project, user=user).first()
        if membership is None:
            raise NotFound("This person is not a member of the project.", code="member.not_found")
        return membership

    def _ensure_other_owner(self, project: Project, membership: Membership) -> None:
        """Callers hold the project lock from _managed_project, so the count cannot change underneath. In an organisation
        project, a member owner is demoted only while another member owner stays (fallback owners come only from leaving)."""
        owners = Membership.objects.filter(project=project, role=Role.OWNER).exclude(pk=membership.pk)
        organisation = FallbackOwners.lock_organisation(project)
        if organisation is not None:
            fallback = FallbackOwners(project, organisation)
            if fallback.is_member(membership.user):
                owners = fallback.member_owners().exclude(pk=membership.pk)
        if membership.role == Role.OWNER and not owners.exists():
            raise Conflict("A project must keep at least one owner.", code="member.last_owner")

    @transaction.atomic
    def add(self, slug: str, orcid: str, role: str) -> Membership:
        project = self._managed_project(slug)
        user = self.directory.by_orcid(orcid)
        membership, created = Membership.objects.get_or_create(project=project, user=user, defaults={"role": role})
        if not created:
            raise Conflict("This person is already a member.", code="member.exists")
        return membership

    @transaction.atomic
    def change_role(self, slug: str, orcid: str, role: str) -> Membership:
        project = self._managed_project(slug)
        membership = self._membership(project, orcid)
        if role != Role.OWNER:
            self._ensure_other_owner(project, membership)
        membership.role = role
        membership.save(update_fields=["role", "updated_at"])
        return membership

    @transaction.atomic
    def remove(self, slug: str, orcid: str) -> None:
        """The last owner of a personal project stays; an organisation project that loses its last member owner gets the
        organisation admins as owners instead (ADR-0026 C5)."""
        project = self._managed_project(slug)
        membership = self._membership(project, orcid)
        organisation = FallbackOwners.lock_organisation(project)
        if organisation is None:
            self._ensure_other_owner(project, membership)
            membership.delete()
            return
        membership.delete()
        if membership.role == Role.OWNER:
            FallbackOwners(project, organisation).ensure(leaving=membership.user)
