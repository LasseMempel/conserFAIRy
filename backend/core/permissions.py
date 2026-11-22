"""All authorization decisions (ADR-0005, docs/domain-model.md § Roles and permissions)."""

from django.contrib.auth.models import AnonymousUser

from django.db.models import Q

from core.models import Membership, OrganisationMembership, Project, VocabularySource

Role = Membership.Role
RANK = {Role.VIEWER: 1, Role.CONTRIBUTOR: 2, Role.EDITOR: 3, Role.OWNER: 4}


class ProjectPermissions:
    """Effective role of one user in one project, and the actions it allows."""

    def __init__(self, user, project: Project):
        self.user = user or AnonymousUser()
        self.project = project
        self.member_role = (  # the caller's own membership; site-admin rights and public access are not memberships
            Membership.objects.filter(project=self.project, user=self.user).values_list("role", flat=True).first()
            if self.user.is_authenticated
            else None
        )
        self.member = self.member_role is not None
        self.role = self._effective_role()

    def _effective_role(self) -> str | None:
        if self.user.is_authenticated and self.user.is_superuser:
            return Role.OWNER
        candidates = []
        if self.member_role:
            candidates.append(self.member_role)
        if self.project.visibility == Project.Visibility.PUBLIC:
            candidates.append(Role.CONTRIBUTOR if self.user.is_authenticated else Role.VIEWER)
        return max(candidates, key=RANK.__getitem__, default=None)

    def _at_least(self, role: str) -> bool:
        return self.role is not None and RANK[self.role] >= RANK[role]

    def can_view(self) -> bool:
        return self.role is not None

    def can_comment(self) -> bool:
        return self._at_least(Role.CONTRIBUTOR)

    def can_edit(self) -> bool:
        return self._at_least(Role.EDITOR)

    def can_release(self) -> bool:
        return self._at_least(Role.EDITOR)

    def can_manage(self) -> bool:
        return self._at_least(Role.OWNER)

    def can_delete(self) -> bool:
        return self._at_least(Role.OWNER)

    @staticmethod
    def visible_projects(user):
        """Queryset of projects the user may see in lists (`None`: anonymous, e.g. seed commands)."""
        user = user or AnonymousUser()
        if user.is_authenticated and user.is_superuser:
            return Project.objects.all()
        public = Project.objects.filter(visibility=Project.Visibility.PUBLIC)
        if not user.is_authenticated:
            return public
        return (public | Project.objects.filter(memberships__user=user)).distinct()


class SourcePermissions:
    """Who may use a vocabulary source (Q29). `internal`: exactly when its project is readable — a binding never grants
    access. Remote sources: logged-in users only (each use is an outbound request). Disabled sources: site admins only."""

    @staticmethod
    def visible_sources(user):
        user = user or AnonymousUser()
        sources = VocabularySource.objects.all()
        if not (user.is_authenticated and user.is_superuser):
            sources = sources.filter(enabled=True)
        internal = Q(kind=VocabularySource.Kind.INTERNAL, project__in=ProjectPermissions.visible_projects(user))
        remote = ~Q(kind=VocabularySource.Kind.INTERNAL) if user.is_authenticated else Q(pk__in=[])
        return sources.filter(internal | remote).select_related("project")


class OrganisationPermissions:
    """Role of one user in one organisation (ADR-0026). Reads memberships only, never their `source` or the login method (C3).
    A site admin acts as fallback organisation admin. Organisation roles grant nothing in projects (C5)."""

    def __init__(self, user, organisation):
        self.user = user or AnonymousUser()
        self.organisation = organisation
        self.role = (
            OrganisationMembership.objects.filter(organisation=organisation, user=self.user)
            .values_list("role", flat=True)
            .first()
            if self.user.is_authenticated
            else None
        )

    def _site_admin(self) -> bool:
        return self.user.is_authenticated and self.user.is_superuser

    def can_view_members(self) -> bool:
        return self.role is not None or self._site_admin()

    def can_manage(self) -> bool:
        return self.role == OrganisationMembership.Role.ADMIN or self._site_admin()

    def can_create_projects(self) -> bool:
        """Any member, admins included (C6); a site admin who is no member neither (its projects would have no member owner)."""
        return self.role is not None
