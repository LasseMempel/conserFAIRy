"""Picking things across projects (WP-139, ADR-0028 § 6): one search over the records of a class (or its subclasses), or of
every class form when no class is given (the same-as pickers of a record, WP-162 D2: the same thing may have another class).

Groups, in this order: `project` (the project the user documents in), `readable` (documentation projects the user is a member of),
`organisation` (other projects of the user's organisations, D3), `public` (other public documentation projects). Every group starts from `ProjectPermissions.visible_projects`, so a private project of
others is never searched: it shows up neither in hits nor in counts or timing. Each group searches at most `PROJECTS_MAX`
projects, newest first, and returns at most `HITS_MAX` hits (D1); a project is searched with the names of its own pinned release.
An organisation membership makes no private project visible (ADR-0026 C9): the `organisation` group holds what the user can read.
"""

from django.db.models import QuerySet

from core.models import Project, Resource
from core.permissions import ProjectPermissions
from core.services.identifiers import UriBuilder
from core.services.record_forms import PinnedProfile
from core.services.record_names import RecordNames

HITS_MAX = 20
PROJECTS_MAX = 50
GROUPS = ("project", "readable", "organisation", "public")


class RecordSearch:
    def __init__(self, user=None):
        self.user = user if getattr(user, "is_authenticated", False) else None
        self._names: dict[int, RecordNames] = {}  # per pinned release: many projects pin the same profile release
        self.uris = UriBuilder()

    def _projects(self, slug: str | None) -> dict[str, QuerySet]:
        documentation = (
            ProjectPermissions.visible_projects(self.user)
            .filter(kind=Project.Kind.DOCUMENTATION, pinned_profile_release__isnull=False)
            .select_related("pinned_profile_release")
        )
        own = documentation.filter(slug=slug) if slug else documentation.none()
        readable = (
            documentation.filter(memberships__user=self.user).exclude(slug=slug) if self.user else documentation.none()
        )
        organisation = (
            documentation.filter(organisation__memberships__user=self.user)
            .exclude(slug=slug)
            .exclude(pk__in=readable.values("pk"))
            if self.user
            else documentation.none()
        )
        public = (
            documentation.filter(visibility=Project.Visibility.PUBLIC)
            .exclude(slug=slug)
            .exclude(pk__in=readable.values("pk"))
            .exclude(pk__in=organisation.values("pk"))
        )
        return {"project": own, "readable": readable, "organisation": organisation, "public": public}

    def _names_of(self, project: Project) -> RecordNames:
        release = project.pinned_profile_release
        if release.pk not in self._names:
            self._names[release.pk] = RecordNames(PinnedProfile.of(release))
        return self._names[release.pk]

    def search(self, q: str, class_uri: str, slug: str | None = None) -> list[dict]:
        groups = self._projects(slug)
        return [{"group": name, "hits": self._group(groups[name], q, class_uri)} for name in GROUPS]

    def _group(self, projects: QuerySet, q: str, class_uri: str) -> list[dict]:
        hits: list[dict] = []
        for project in projects.order_by("-created_at", "slug")[:PROJECTS_MAX]:
            names = self._names_of(project)
            classes = names.classes_of(class_uri) if class_uri else list(names.classes)
            if not classes:
                continue
            records = (
                Resource.objects.filter(project=project, type__in=classes, status=Resource.Status.ACTIVE)
                .filter(names.matching(q))
                .order_by("-updated_at", "local_id")[: HITS_MAX - len(hits)]
            )
            for record in records:
                record.project = project  # the URI and the parent lookup read it; saves a query per hit
                hits.append(self._hit(record, names))
            if len(hits) >= HITS_MAX:
                break
        return hits

    def _hit(self, record: Resource, names: RecordNames) -> dict:
        return {
            "uri": self.uris.resource_uri(record),
            "label": names.name(record) or record.local_id,
            "project_title": record.project.title,
            "class_label": names.class_label(record.type),
        }
