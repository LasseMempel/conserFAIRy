"""`internal` adapter: a vocabulary project of the app, read through GraphService (ADR-0008, ADR-0015)."""

from django.contrib.postgres.search import TrigramWordSimilarity
from django.db.models import Q
from django.db.models.functions import Greatest

from core.models import Resource, ResourceLink
from core.models.resources import label_text
from core.schemas.skos import BROADER, CONCEPT
from core.services.errors import NotFound
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder, is_absolute_uri
from core.services.releases import ReleaseService
from core.services.sources.base import ConceptRef, VocabularyAdapter


class InternalAdapter(VocabularyAdapter):
    """Other projects see the current vocabulary, limited to concepts in its latest release (= ever released, ADR-0004): current
    labels and status; concepts never released stay inside their project (ADR-0025 B4). Deprecated concepts are never offered
    (search, roots, children); `get` and `ancestors` still answer for them. A released concept whose parents are all unreleased
    is a root here (Q81)."""

    capabilities = frozenset({"branch_search", "fuzzy", "tree"})

    def __init__(self, source):
        super().__init__(source)
        self.project = source.project
        self.graph = GraphService(BROADER)
        self.uris = UriBuilder()
        self.scheme = self.uris.project_uri(self.project)
        self.namespace = self.uris.project_namespace(self.project)

    # --- helpers -----------------------------------------------------------------
    def _released(self):
        return Resource.objects.filter(
            project=self.project, type=CONCEPT, local_id__in=ReleaseService.latest_local_ids(self.project)
        )

    def _concepts(self):
        return self._released().select_related("project")

    def _offered(self):
        return self._concepts().exclude(status=Resource.Status.DEPRECATED)

    def _resource(self, uri: str) -> Resource:
        """A concept URI → its resource: kept URIs are the local id, minted ones are namespace + notation."""
        local_id = uri if not uri.startswith(self.namespace) else uri.removeprefix(self.namespace)
        resource = self._concepts().filter(local_id__in={uri, local_id}).first()
        if resource is None:
            raise NotFound("Concept not found in this source.", code="source.concept_not_found")
        return resource

    def _ref(self, resource: Resource, has_children: bool) -> ConceptRef:
        notation = resource.data.get("notation") or (None if is_absolute_uri(resource.local_id) else resource.local_id)
        return ConceptRef(
            uri=self.uris.resource_uri(resource),
            labels=resource.data.get("prefLabel", {}),
            notation=notation,
            scheme=self.scheme,
            has_children=has_children,
            license=self.project.license or None,
        )

    def _refs(self, resources) -> list[ConceptRef]:
        """`has_children` counts released children only, so an unreleased one is never hinted at; one query per answer."""
        resources = list(resources)
        # Children first, then which of them are released: the release check then runs on a handful of rows, not the vocabulary.
        links = list(
            ResourceLink.objects.filter(property=BROADER, target__in=[r.pk for r in resources]).values_list(
                "target_id", "source_id"
            )
        )
        released = set(self._released().filter(pk__in={child for _, child in links}).values_list("pk", flat=True))
        parents = {parent for parent, child in links if child in released}
        return [self._ref(r, r.pk in parents) for r in resources]

    def _sorted(self, resources, lang: str) -> list[ConceptRef]:
        refs = self._refs(resources)
        return sorted(refs, key=lambda ref: (ref.labels.get(lang) or next(iter(ref.labels.values()), "")).casefold())

    def _branch_ids(self, roots: list[str]) -> set[int]:
        ids: set[int] = set()
        for uri in roots:
            root = self._resource(uri)
            ids |= {root.pk, *self.graph.descendant_ids(root)}
        return ids

    # --- interface ---------------------------------------------------------------
    def search(self, q: str, roots: list[str], lang: str, limit: int) -> list[ConceptRef]:
        """Substring match (LIKE) or fuzzy word similarity (pg_trgm `%>`) on lowercase prefLabel/altLabel, both index-backed."""
        pref, alt, term = label_text("prefLabel"), label_text("altLabel"), q.lower()
        matches = (
            self._offered()
            .alias(pref_text=pref, alt_text=alt)
            .filter(
                Q(pref_text__contains=term)
                | Q(alt_text__contains=term)
                | Q(pref_text__trigram_word_similar=term)
                | Q(alt_text__trigram_word_similar=term)
            )
        )
        if roots:
            matches = matches.filter(pk__in=self._branch_ids(roots))
        ranked = matches.annotate(score=Greatest(TrigramWordSimilarity(term, pref), TrigramWordSimilarity(term, alt)))
        return self._refs(ranked.order_by("-score", "local_id")[:limit])

    def roots(self, lang: str) -> list[ConceptRef]:
        top = self.graph.roots(self.project, CONCEPT, parents=self._released()).values("pk")  # Q81
        return self._sorted(self._offered().filter(pk__in=top), lang)

    def children(self, uri: str, lang: str) -> list[ConceptRef]:
        children = self.graph.children(self._resource(uri)).values("pk")
        return self._sorted(self._offered().filter(pk__in=children), lang)

    def ancestors(self, uri: str) -> list[ConceptRef]:
        path = self.graph.ancestors(self._resource(uri))
        by_pk = {r.pk: r for r in self._concepts().filter(pk__in=[r.pk for r in path])}
        return self._refs(by_pk[r.pk] for r in reversed(path) if r.pk in by_pk)

    def get(self, uri: str) -> ConceptRef:
        return self._refs([self._resource(uri)])[0]
