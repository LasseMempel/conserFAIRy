"""Filters and order of the resource list (WP-117). Property names come from the registry, never from raw input (ADR-0018)."""

from django.db.models import F, Func, Q, QuerySet, TextField, Value
from django.db.models.fields.json import KeyTextTransform, KeyTransform
from django.db.models.functions import Cast, Coalesce, Lower, NullIf

from core.models import Project, Resource
from core.models.resources import label_text
from core.schemas.registry import PropertyInfo, expand, registry
from core.services.errors import Invalid
from core.services.graph import GraphService
from core.services.resources import ResourceService

DEFAULT_TYPE = "skos:Concept"
CODE = "code"


class _AnyLanguage(Func):
    """The first value of a language map in any language (a list's first item), as text. The path is a constant."""

    template = "jsonb_path_query_first(%(expressions)s, '$.*[0]') #>> '{}'"
    output_field = TextField()


class DescribedPage:
    """A queryset that the paginator slices and counts in SQL; only the sliced rows are described (50 000 concepts)."""

    def __init__(self, queryset: QuerySet):
        self.queryset = queryset

    def __len__(self) -> int:
        return self.queryset.count()

    def __getitem__(self, page: slice) -> list[dict]:
        return [ResourceService.describe(r) for r in self.queryset[page]]


class ResourceQuery:
    """The resources of one project, filtered and ordered as `GET …/resources` asks."""

    def __init__(self, project: Project, type: str | None = None):
        self.project = project
        self.type = type
        self.queryset = Resource.objects.filter(project=project).select_related("project")
        if type:
            self.queryset = self.queryset.filter(type=expand(type))
        self._order = [F("local_id").asc()]

    # --- registry -----------------------------------------------------------
    def _registry_type(self) -> str:
        return self.type or DEFAULT_TYPE

    def _property(self, name: str, parameter: str) -> PropertyInfo:
        """A stored property of the type; anything else is a coded 422 (the name never reaches SQL unchecked)."""
        try:
            stored = {p.name: p for p in registry.properties(self._registry_type()) if not p.derived}
        except KeyError:
            raise Invalid(f"Unknown type {self.type!r}.", field="type", code="resource.unknown_type") from None
        if name not in stored:
            raise Invalid(
                f"Unknown property {name!r}.",
                field=parameter,
                code="resource.unknown_property",
                params={"property": name},
            )
        return stored[name]

    @staticmethod
    def hierarchy(type_curie: str) -> PropertyInfo:
        """The hierarchy property of a type (`broader`, `subClassOf`, `subPropertyOf`); 422 for a type without one."""
        try:
            prop = registry.hierarchy_property(type_curie)
        except KeyError:
            prop = None
        if prop is None:
            raise Invalid(
                f"No hierarchy for type {type_curie!r}.",
                ["Use skos:Concept, owl:Class, owl:ObjectProperty or owl:DatatypeProperty."],
                field="type",
                code="resource.no_hierarchy",
            )
        return prop

    # --- filters ------------------------------------------------------------
    def children_of(self, parent: str, hierarchy_iri: str) -> "ResourceQuery":
        children = GraphService(hierarchy_iri).children(ResourceService(self.project).get(parent))
        self.queryset = self.queryset.filter(pk__in=children.values("pk"))
        return self

    def under(self, local_id: str) -> "ResourceQuery":
        """All descendants of an entry of this project (the entry excluded), up to `MAX_DEPTH` levels (ADR-0015).
        The project filter keeps out resources of other projects that link into this one."""
        top = ResourceService(self.project).get(local_id)
        ids = GraphService(expand(self.hierarchy(self._registry_type()).iri)).descendant_ids(top)
        self.queryset = self.queryset.filter(pk__in=ids)
        return self

    def search(self, term: str) -> "ResourceQuery":
        """The type's label (trigram-indexed expression, WP-018) contains the term, or the code starts with it."""
        try:
            label = registry.label_property(self._registry_type())
        except (KeyError, StopIteration):
            label = "prefLabel"
        term = term.lower()
        self.queryset = self.queryset.alias(_label=label_text(label)).filter(
            Q(_label__contains=term) | Q(local_id__istartswith=term)
        )
        return self

    def status(self, status: str) -> "ResourceQuery":
        self.queryset = self.queryset.filter(status=status)
        return self

    def missing(self, name: str) -> "ResourceQuery":
        """Value absent, null or empty (`""`, `{}`, `[]`)."""
        key = self._property(name, "missing").name
        empty = (
            Q(**{f"data__{key}": None})
            | Q(**{f"data__{key}": ""})
            | Q(**{f"data__{key}": {}})
            | Q(**{f"data__{key}": []})
        )
        self.queryset = self.queryset.filter(~Q(data__has_key=key) | empty)
        return self

    # --- order --------------------------------------------------------------
    def _sort_value(self, prop: PropertyInfo, lang: str):
        value = KeyTransform(prop.name, "data")
        if prop.lang:
            preferred = KeyTextTransform(0, KeyTransform(lang, value)) if prop.multi else KeyTextTransform(lang, value)
            text = Coalesce(preferred, _AnyLanguage(value))
        elif prop.multi:
            text = KeyTextTransform(0, value)
        elif prop.kind == "literal":
            text = KeyTextTransform(prop.name, "data")
        else:  # references, links, agents: their JSON text
            text = Cast(value, TextField())
        return NullIf(Lower(text), Value(""))

    def sort(self, sort: str, lang: str) -> "ResourceQuery":
        """`code` or a stored property, `-` for descending; empty values last; `local_id` breaks ties."""
        descending = sort.startswith("-")
        name = sort.removeprefix("-")
        if name == CODE:
            self._order = [F("local_id").desc() if descending else F("local_id").asc()]
            return self
        value = self._sort_value(self._property(name, "sort"), lang)
        primary = value.desc(nulls_last=True) if descending else value.asc(nulls_last=True)
        self._order = [primary, F("local_id").asc()]
        return self

    def page(self) -> DescribedPage:
        return DescribedPage(self.queryset.order_by(*self._order))
