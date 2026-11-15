"""Binding checks for concept values (WP-018 task 4, ADR-0008, ADR-0017).

Called by the record validator (WP-017) for each concept value; returns conformance issues, never blocks a write.
"""

from core.services.errors import NotFound
from core.services.sources.service import VocabularySourceService


class BindingChecker:
    """value: `{"uri", "label", …}`; binding: `{source, scheme, roots, select, allow_manual}` (domain model § Profiles and records)."""

    def __init__(self, user=None):
        self.sources = VocabularySourceService(user)

    def check(self, path: str, value: dict, bindings: list[dict]) -> list[dict]:
        """No issue if any binding accepts the value; otherwise one `binding.outside` warning (values stay valid)."""
        uri = value.get("uri")
        if not uri or not bindings or any(self._accepts(b, uri) for b in bindings):
            return []
        return [{"path": path, "level": "warning", "code": "binding.outside", "message": "issues.binding_outside"}]

    def _accepts(self, binding: dict, uri: str) -> bool:
        try:
            source_id = binding.get("source")
            if source_id is None:  # looked up by scheme URI at use time (Q33)
                found = self.sources.by_scheme(binding.get("scheme", ""))
                if found is None:
                    return False
                source_id = found.pk
            adapter = self.sources.adapter(source_id)
            concept = adapter.get(uri)
            path = {ref.uri for ref in adapter.ancestors(uri)}
        except NotFound:  # not in this source, or the source is not usable for the user
            return False
        if binding.get("scheme") and concept.scheme != binding["scheme"]:
            return False
        roots = set(binding.get("roots") or [])
        if roots and uri not in roots and not roots & path:
            return False
        return not (binding.get("select") == "leaf" and concept.has_children)
