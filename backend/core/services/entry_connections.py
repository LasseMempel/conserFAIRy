"""Connections of an entry (WP-140, ADR-0028 § 12): the records, terms, classes and properties of other projects the viewer may
read that link to a record, term, class or property, grouped by relation; it shows what linking makes visible.

Every `ResourceLink` row whose target is the entry (or, unresolved, whose `target_uri` is its URI) counts, whatever wrote it (a record's `sameAs`, a term value, a concept's
`exactMatch`, a class's `subClassOf` …), so no kind needs its own code. Only projects in `visible_projects` are read: for the rows,
for the names of the linking entries and for the labels of the properties. Names of linking records come from their own project's
pinned release (`RecordNames`); the name a record stored for its target is never read back. Authorization of the entry itself is
done by the caller (core/api). `EntryNames` and `PropertyNames` are shared with the neighbourhood graph (WP-042).
"""

from functools import cached_property

from django.db.models import QuerySet

from core.models import Project, Resource
from core.permissions import ProjectPermissions
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.schemas.registry import registry
from core.schemas.skos import CONCEPT
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.profile_schema import LINK_KEYS
from core.services.record_forms import PinnedProfile
from core.services.record_names import RecordNames, pick
from core.services.resource_guards import _label

KINDS = {CONCEPT: "term", OWL_CLASS: "class", OBJECT_PROPERTY: "property", DATATYPE_PROPERTY: "property"}
PROPERTY_TYPES = (OBJECT_PROPERTY, DATATYPE_PROPERTY)


class PropertyNames:
    """What a relation is called: the built-in name the UI translates and the ontology label from a readable project."""

    def __init__(self, visible: QuerySet):
        self.visible = visible

    @cached_property
    def registry_names(self) -> dict[str, str]:
        """Property IRI → the name the UI translates (`resources.properties.<name>`, `sameAs`/`seeAlso` of records)."""
        names = {iri: key for key, iri in LINK_KEYS.items()}
        for type_iri in registry.types():
            names.update({p.iri: p.name for p in registry.properties(type_iri) if p.iri not in names})
        return names

    def labels(self, iris: set[str]) -> dict[str, dict]:
        """The ontology label of each property, from the first readable project (by slug) that holds it; one query."""
        rows = (
            Resource.objects.filter(local_id__in=iris, type__in=PROPERTY_TYPES, project__in=self.visible)
            .order_by("project__slug")
            .values_list("local_id", "data__label")
        )
        labels: dict[str, dict] = {}
        for iri, label in rows:
            if isinstance(label, dict) and label:
                labels.setdefault(iri, label)
        return labels


class EntryNames:
    """Name and kind of a readable entry; one `RecordNames` per pinned release (many projects pin the same profile release)."""

    def __init__(self):
        self._names: dict[int, RecordNames] = {}

    @staticmethod
    def is_record(resource: Resource) -> bool:
        return resource.project.kind == Project.Kind.DOCUMENTATION

    def kind(self, resource: Resource) -> str:
        return "record" if self.is_record(resource) else KINDS.get(resource.type, "property")

    def name(self, resource: Resource) -> str:
        return self._record_name(resource) if self.is_record(resource) else self._resource_name(resource)

    def _record_name(self, record: Resource) -> str:
        pin = record.project.pinned_profile_release_id
        if pin is None:
            return record.local_id
        if pin not in self._names:
            self._names[pin] = RecordNames(PinnedProfile.of(record.project.pinned_profile_release))
        return self._names[pin].name(record) or record.local_id

    @staticmethod
    def _resource_name(resource: Resource) -> str:
        label = _label(resource.data, resource.local_id)
        return (pick(label) if isinstance(label, dict) else label) or resource.local_id


class ConnectionsService:
    def __init__(self, user=None):
        self.visible = ProjectPermissions.visible_projects(user)
        self.properties = PropertyNames(self.visible)
        self.entries = EntryNames()

    def of(self, resource: Resource) -> dict:
        groups = GraphService.incoming(resource, UriBuilder().resource_uri(resource), self.visible)
        labels = self.properties.labels({group["property"] for group in groups})
        return {
            "groups": [
                {
                    "property": group["property"],
                    "inverse": group["inverse"],
                    "name": self.properties.registry_names.get(group["property"]),
                    "label": labels.get(group["property"]),
                    "total": group["total"],
                    "entries": [self._entry(source) for source in group["sources"]],
                }
                for group in groups
            ]
        }

    def _entry(self, source: Resource) -> dict:
        return {
            "project_title": source.project.title,
            "slug": source.project.slug,
            "local_id": source.local_id,
            "label": self.entries.name(source),
            "kind": self.entries.kind(source),
        }
