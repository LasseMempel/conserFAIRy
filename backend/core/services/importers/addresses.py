"""Own work continued at conserFAIRy addresses (WP-219, Q177, ADR-0020 footnote): before anything is stored, every entry inside
the file's namespace gets a minted notation, references to it follow, and its old URI becomes a match on the entry."""

from core.services.identifiers import NotationGenerator, is_absolute_uri
from core.services.importers.mapping import MappedImport


def remap(value, notations: dict[str, str]):
    """`{"ref": old}` → `{"ref": notation}` anywhere in a stored value; references to entries that do not move stay."""
    if isinstance(value, dict):
        if value.keys() == {"ref"} and value["ref"] in notations:
            return {"ref": notations[value["ref"]]}
        return {key: remap(inner, notations) for key, inner in value.items()}
    if isinstance(value, list):
        return [remap(inner, notations) for inner in value]
    return value


class AddressMove:
    """`match_fields`: stored type → the multi-valued field that keeps the old URI (`exactMatch`, `equivalentClass`, …);
    `file_codes`: moved entries keep the code the file gave them (`data.notation`, Q183), else they drop it."""

    def __init__(self, match_fields: dict[str, str], file_codes: bool = True):
        self.match_fields = match_fields
        self.file_codes = file_codes

    def apply(self, result: MappedImport, namespace: str) -> None:
        """Re-addresses `result` in place; entries outside `namespace` are foreign (ADR-0032 § 2) and keep their URI. The file's
        version IRI named the old namespace and is dropped; the report lists old URI → notation in the order of the items."""
        moved = [lid for _, lid, _ in result.items if is_absolute_uri(lid) and lid.startswith(namespace)]
        codes = {data["notation"] for _, _, data in result.items if isinstance(data.get("notation"), str)}
        notations = dict(zip(moved, NotationGenerator().batch(len(moved), codes)))
        result.items = [
            (type_iri, notations.get(lid, lid), self._data(type_iri, lid, data, notations))
            for type_iri, lid, data in result.items
        ]
        result.deprecations = {
            notations.get(lid, lid): remap(replacement, notations) for lid, replacement in result.deprecations.items()
        }
        result.version_iri = None
        result.report["addresses"] = [{"old": old, "notation": notation} for old, notation in notations.items()]

    def _data(self, type_iri: str, lid: str, data: dict, notations: dict[str, str]) -> dict:
        data = remap(data, notations)
        if lid in notations:
            if not self.file_codes:
                data.pop("notation", None)
            field = self.match_fields[type_iri]
            data[field] = [*data.get(field, []), {"uri": lid}]
        return data
