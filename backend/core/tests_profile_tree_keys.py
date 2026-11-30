"""Record keys from path steps (domain model § Resource data format, WP-024 follow-up); relations from pages (WP-227 D1)."""

from core.services.profile_tree import HERE, PART, THERE, ProfileTree

PLAN, COND = "https://a.example/Plan", "https://a.example/Cond"
PAGES = {"https://a.example/Obj", PLAN}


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
        ],
        PAGES,
    )
    keys = [node.key for node in tree.root.ordered()]
    assert keys == ["name", "name~2", "name~3"]
    assert not any("." in k or "/" in k for k in keys)


def entity(order: int, target: str, inverse: bool, cls: str | None = None) -> dict:
    step = {"property": "https://a.example/about", "inverse": inverse, **({"class": cls} if cls else {})}
    return {**field("https://a.example/about", order), "value_kind": "entity", "path": [step], "target_class": target}


LIST = entity(2, PLAN, True)  # a page, reached backwards: the link is stored in the plans
SECTION = entity(3, COND, True, COND)  # no page: a part


def test_a_list_and_a_section_on_the_same_property_are_both_qualified():  # Q161
    tree = ProfileTree([field("https://a.example/name", 1), LIST, SECTION], PAGES)
    section, list_node = tree.root.ordered()[1], tree.list_root.ordered()[0]
    assert section.qualified and list_node.qualified
    assert section.key == "^about@Cond"
    assert list(tree.lists) == ["^about"]  # the list's own key is not record data and stays as it was


def test_a_list_alone_and_a_section_alone_stay_unqualified():
    for fields in ([field("https://a.example/name", 1), LIST], [field("https://a.example/name", 1), SECTION]):
        tree = ProfileTree(fields, PAGES)
        assert not any(n.qualified for n in tree.nodes()) and not any(n.qualified for n in tree.nodes(tree.list_root))
    assert ProfileTree([SECTION], PAGES).root.ordered()[0].key == "^about"


def test_the_pages_decide_part_link_here_and_link_there():
    forward = entity(4, PLAN, False)
    tree = ProfileTree([field("https://a.example/name", 1), LIST, SECTION, forward], PAGES)
    assert [(n.key, n.relation) for n in tree.root.ordered()] == [
        ("name", None),
        ("^about@Cond", PART),
        ("about", HERE),
    ]
    assert [(n.key, n.relation) for n in tree.list_root.ordered()] == [("^about@value", THERE)]
    assert list(tree.lists) == ["^about"]
    without_page = ProfileTree([LIST, forward], {"https://a.example/Obj"})  # the same fields without a page of plans
    assert [n.relation for n in without_page.root.ordered()] == [PART, PART] and not without_page.lists
