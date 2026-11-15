"""Vocabulary source use cases (WP-018): internal sources of vocabulary projects, lookup with permissions, adapters."""

from django.db.models import Exists, OuterRef

from core.models import Project, Release, VocabularySource
from core.permissions import SourcePermissions
from core.services.errors import NotFound
from core.services.identifiers import UriBuilder
from core.services.sources.base import VocabularyAdapter
from core.services.sources.internal import InternalAdapter

ADAPTERS: dict[str, type[VocabularyAdapter]] = {
    VocabularySource.Kind.INTERNAL: InternalAdapter
}  # jskos/sparql: WP-060/061


class VocabularySourceService:
    def __init__(self, user=None):
        self.user = user

    @staticmethod
    def ensure_internal(project: Project) -> VocabularySource | None:
        """Called for every new project (explicit, no signal; Q29); only vocabulary projects get a source."""
        if project.kind != Project.Kind.VOCABULARY:
            return None
        source, _ = VocabularySource.objects.get_or_create(
            project=project, defaults={"kind": VocabularySource.Kind.INTERNAL}
        )
        return source

    def list(self):
        """Usable sources; `published`: a remote source, or a vocabulary with a release (only released concepts are offered,
        ADR-0025 B4)."""
        released = Exists(Release.objects.filter(project=OuterRef("project")))
        return SourcePermissions.visible_sources(self.user).annotate(released=released)

    def get(self, source_id: int) -> VocabularySource:
        """A source the user may use; anything else is reported as missing (no existence leak)."""
        source = self.list().filter(pk=source_id).first()
        if source is None:
            raise NotFound("Source not found.", code="source.not_found")
        return source

    def adapter(self, source_id: int) -> VocabularyAdapter:
        source = self.get(source_id)
        adapter = ADAPTERS.get(source.kind)
        if adapter is None:
            raise NotFound(f"No adapter for {source.kind!r} sources yet.", code="source.no_adapter")
        return adapter(source)

    def matching(self, scheme: str) -> "list[VocabularySource]":
        """Usable sources whose scheme URI is `scheme`: published ones first, then internal ones, then oldest. URIs are not unique
        across projects (WP-072): several copies of one vocabulary can match."""
        uris = UriBuilder()
        candidates = sorted(
            self.list(), key=lambda s: (not self.published(s), s.kind != VocabularySource.Kind.INTERNAL, s.pk)
        )
        return [s for s in candidates if (uris.project_uri(s.project) if s.project else s.scheme_uri) == scheme]

    def by_scheme(self, scheme: str) -> VocabularySource | None:
        """The source a binding without `source` uses (Q33): the first of `matching`."""
        return next(iter(self.matching(scheme)), None)

    def fix_ambiguous(self, fields: "list[dict]") -> None:
        """WP-072 D6: a binding without `source` whose scheme several usable sources share gets the one `by_scheme` would pick,
        so the choice is visible in the profile and does not change when another copy appears. Changes `fields` in place."""
        for binding in (b for f in fields for b in f.get("bindings") or [] if b.get("source") is None):
            matches = self.matching(binding["scheme"])
            if len(matches) > 1:
                binding["source"] = matches[0].pk

    @staticmethod
    def published(source: VocabularySource) -> bool:
        if source.project_id is None:
            return True
        released = getattr(source, "released", None)
        return released if released is not None else Release.objects.filter(project_id=source.project_id).exists()

    @classmethod
    def describe(cls, source: VocabularySource) -> dict:
        """Title, scheme and license; read from the project for internal sources, never copied."""
        if source.project is not None:
            project = source.project
            return {
                "id": source.pk,
                "kind": source.kind,
                "title": project.title,
                "scheme_uri": UriBuilder().project_uri(project),
                "project": project.slug,
                "license": project.license or None,
                "published": cls.published(source),
                "capabilities": sorted(ADAPTERS[source.kind].capabilities),
            }
        adapter = ADAPTERS.get(source.kind)
        return {
            "id": source.pk,
            "kind": source.kind,
            "title": source.title,
            "scheme_uri": source.scheme_uri,
            "project": None,
            "license": source.license_info.get("license"),
            "published": True,
            "capabilities": sorted(adapter.capabilities) if adapter else [],
        }
