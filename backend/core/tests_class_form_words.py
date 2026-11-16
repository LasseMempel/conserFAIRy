"""Class form words (WP-148 D6, Q117): required, not reserved, defaults on create from the class labels with a suffix when taken."""

import pytest

from core.models import Profile, Project
from core.schemas.words import free_word
from core.services.profiles import ProfileService
from core.testing.profiles import EX, import_profile


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


class TestDefaultWords:
    def test_create_derives_missing_words_from_class_labels(self, world, ontology):  # D6, Q117
        users, _ = world
        source, _ = import_profile(users["other"])
        release = Profile.objects.get(project=source).ontology_release
        target = Project.objects.create(slug="bare", kind="profile", title={"en": "b"})
        forms = [
            {"class": EX + "Part", "fields": [], "word": "doc"},
            {"class": EX + "Doc", "fields": []},  # label "Doc", taken → suffix
            {"class": EX + "Not_in_the_model", "fields": []},  # no label → local name
            {"class": EX + "--", "fields": []},  # neither → `class`
        ]
        profile = ProfileService().create(target, release, forms, EX + "Doc")
        assert [f["word"] for f in profile.class_forms] == ["doc", "doc-2", "not-in-the-model", "class"]

    @pytest.mark.parametrize(
        "word,taken,expected",
        [("object", {"object"}, "object-2"), ("object", {"object", "object-2"}, "object-3"), ("new", set(), "new-2")],
    )
    def test_free_word_suffixes_taken_and_reserved_words(self, word, taken, expected):
        assert free_word(word, taken) == expected
        assert len(free_word("x" * 40, {"x" * 40})) == 40
