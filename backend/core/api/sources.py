"""Vocabulary source endpoints under /api/sources (WP-018). Logic lives in core.services.sources; visibility per Q29."""
from django.http import HttpRequest
from ninja import Query, Router

from core.schemas.fields import LANG_TAG, HttpUri
from core.schemas.sources import ConceptRefOut, SourceOut
from core.services.sources.service import VocabularySourceService

router = Router(tags=["sources"])
Lang = Query("de", pattern=LANG_TAG.pattern)


def _refs(refs) -> list[dict]:
    return [ref.as_dict() for ref in refs]


@router.get("", response=list[SourceOut], auth=None)
def list_sources(request: HttpRequest):
    service = VocabularySourceService(request.user)
    return [service.describe(source) for source in service.list()]


@router.get("/{source_id}/search", response=list[ConceptRefOut], auth=None)
def search_concepts(request: HttpRequest, source_id: int, q: str = Query(..., min_length=1, max_length=200),
                    scheme: HttpUri | None = None, roots: list[HttpUri] = Query([], max_length=20),
                    lang: str = Lang, limit: int = Query(20, ge=1, le=100)):
    """Labels (prefLabel, altLabel) matching `q` by substring or fuzzy similarity, best first; `roots` restricts to branches."""
    adapter = VocabularySourceService(request.user).adapter(source_id)
    if scheme and VocabularySourceService.describe(adapter.source)["scheme_uri"] != scheme:
        return []
    return _refs(adapter.search(q, roots, lang, limit))


@router.get("/{source_id}/roots", response=list[ConceptRefOut], auth=None)
def source_roots(request: HttpRequest, source_id: int, lang: str = Lang):
    return _refs(VocabularySourceService(request.user).adapter(source_id).roots(lang))


@router.get("/{source_id}/children", response=list[ConceptRefOut], auth=None)
def concept_children(request: HttpRequest, source_id: int, uri: HttpUri, lang: str = Lang):
    return _refs(VocabularySourceService(request.user).adapter(source_id).children(uri, lang))


@router.get("/{source_id}/ancestors", response=list[ConceptRefOut], auth=None)
def concept_ancestors(request: HttpRequest, source_id: int, uri: HttpUri):
    """From the top concept down to the parent of `uri`."""
    return _refs(VocabularySourceService(request.user).adapter(source_id).ancestors(uri))


@router.get("/{source_id}/concept", response=ConceptRefOut, auth=None)
def get_concept(request: HttpRequest, source_id: int, uri: HttpUri):
    return VocabularySourceService(request.user).adapter(source_id).get(uri).as_dict()
