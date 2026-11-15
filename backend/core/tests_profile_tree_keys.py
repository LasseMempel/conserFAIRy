"""Record keys from path steps (domain model § Resource data format, WP-024 follow-up)."""

from core.services.profile_tree import ProfileTree


def field(prop: str, order: int) -> dict:
    return {
        "path": [{"property": prop}],
        "value_kind": "text",
        "widget": "text",
        "obligation": "optional",
        "order": order,
    }


def test_same_local_name_from_two_namespaces_is_numbered():
    tree = ProfileTree(
        [
            field("https://a.example/name", 1),
            field("https://b.example/name", 2),
            field("https://c.example/v1.0/name", 3),
        ]
    )
    keys = [node.key for node in tree.root.ordered()]
    assert keys == ["name", "name~2", "name~3"]
    assert not any("." in k or "/" in k for k in keys)
