"""Projects another project is connected to (WP-072 D5): where its `{uri}` links look first, before any public project."""

from core.models import Profile, Project, VocabularySource
from core.permissions import ProjectPermissions
from core.services.sources.service import VocabularySourceService


class ProjectConnections:
    """Connections come from existing relations only: an ontology's `imports`, the vocabularies bound in a profile's fields, and
    for a documentation project the vocabularies bound in its pinned profile release. Only projects `user` can read count, so a
    link never points into a project the writer could not read (a binding can name any source id)."""

    def __init__(self, project: Project, user=None):
        self.project = project
        self.user = user

    def project_ids(self) -> set[int]:
        ids = self._candidates()
        if not ids:
            return set()
        return set(ProjectPermissions.visible_projects(self.user).filter(pk__in=ids).values_list("pk", flat=True))

    def _candidates(self) -> set[int]:
        kind = self.project.kind
        if kind == Project.Kind.ONTOLOGY:
            return set(self.project.imports.values_list("project_id", flat=True))
        if kind == Project.Kind.PROFILE:
            profile = Profile.objects.filter(project=self.project).only("class_forms").first()
            return self._bound(profile.class_forms) if profile else set()
        if kind == Project.Kind.DOCUMENTATION and self.project.pinned_profile_release_id:
            content = self.project.pinned_profile_release.snapshot.get("profile") or {}
            return self._bound(content.get("class_forms", []))
        return set()

    def _bound(self, class_forms: list[dict]) -> set[int]:
        """Projects of the internal sources the bindings of the class forms name, or find by scheme URI (Q33)."""
        entries = [e for form in class_forms for e in form["fields"] + form.get("vocabulary_defaults", [])]
        bindings = [b for e in entries for b in e.get("bindings") or []]
        explicit = {b["source"] for b in bindings if b.get("source") is not None}
        ids = set(
            VocabularySource.objects.filter(pk__in=explicit, project__isnull=False).values_list("project_id", flat=True)
        )
        sources = VocabularySourceService(self.user)
        for scheme in {b["scheme"] for b in bindings if b.get("source") is None and b.get("scheme")}:
            found = sources.by_scheme(scheme)
            if found is not None and found.project_id:
                ids.add(found.project_id)
        return ids
