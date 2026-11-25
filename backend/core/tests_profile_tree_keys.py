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


LIST = {**field("https://a.example/about", 2), "nesting": "list", "target_class": "https://a.example/Plan"}
LIST["path"] = [{"property": "https://a.example/about", "inverse": True}]
SECTION = {
    **field("https://a.example/about", 3),
    "path": [{"property": "https://a.example/about", "inverse": True, "class": "https://a.example/Cond"}],
    "nesting": "inline",
    "target_class": "https://a.example/Cond",
}


def test_a_list_and_a_section_on_the_same_property_are_both_qualified():  # Q161
    tree = ProfileTree([field("https://a.example/name", 1), LIST, SECTION])
    section, list_node = tree.root.ordered()[1], tree.list_root.ordered()[0]
    assert section.qualified and list_node.qualified
    assert section.key == "^about@Cond"
    assert list(tree.lists) == ["^about"]  # the list's own key is not record data and stays as it was


def test_a_list_alone_and_a_section_alone_stay_unqualified():
    for fields in ([field("https://a.example/name", 1), LIST], [field("https://a.example/name", 1), SECTION]):
        tree = ProfileTree(fields)
        assert not any(n.qualified for n in tree.nodes()) and not any(n.qualified for n in tree.nodes(tree.list_root))
    assert ProfileTree([SECTION]).root.ordered()[0].key == "^about"
