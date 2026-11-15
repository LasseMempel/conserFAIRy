"""Hierarchy cycles within one import batch (split from `ResourceService`, WP-150)."""

from collections.abc import Callable

from core.schemas.registry import registry
from core.services.errors import ErrorItem


class HierarchyCycles:
    """Cycles over the hierarchy property of each type (broader, subClassOf, subPropertyOf) within one batch."""

    def __init__(self, label: Callable[[dict, str], dict | str]):
        self.label = label  # the name of a resource in messages (ADR-0027 `label`)

    def within(self, cleaned: list[tuple[str, str, dict]]) -> list[ErrorItem]:
        parents: dict[str, list[str]] = {}
        data_of = {lid: data for _, lid, data in cleaned}
        for type_iri, lid, data in cleaned:
            prop = registry.hierarchy_property(type_iri)
            values = data.get(prop.name) if prop else None
            values = values if isinstance(values, list) else [values] if values else []
            parents[lid] = [v["ref"] for v in values if "ref" in v]
        errors, state = [], {}  # state: 1 = on the current path, 2 = done
        for start in parents:
            if start in state:
                continue
            state[start], stack = 1, [(start, iter(parents[start]))]
            while stack:
                node, pending = stack[-1]
                parent = next(pending, None)
                if parent is None:
                    state[node] = 2
                    stack.pop()
                elif state.get(parent) == 1:
                    errors.append(
                        ErrorItem(
                            f"{start}: hierarchy cycle via {parent!r}",
                            "resource.cycle",
                            {"label": self.label(data_of[start], start)},
                        )
                    )
                elif parent not in state and parent in parents:
                    state[parent] = 1
                    stack.append((parent, iter(parents[parent])))
        return errors
