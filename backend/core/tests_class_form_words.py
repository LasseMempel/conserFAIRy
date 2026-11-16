"""Class form words (WP-148 D6): defaults on create from the class labels of the data model release."""

import pytest

from core.models import Profile, Project
from core.services.profiles import ProfileService
from core.testing.profiles import EX, import_profile


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


class TestDefaultWords:
    def test_create_derives_missing_words_from_class_labels(self, world, ontology):  # D6
        users, _ = world
        source, _ = import_profile(users["other"])
        release = Profile.objects.get(project=source).ontology_release
        target = Project.objects.create(slug="bare", kind="profile", title={"en": "b"})
        forms = [{"class": EX + "Doc", "fields": []}, {"class": EX + "Part", "fields": [], "word": ""}]
        profile = ProfileService().create(target, release, forms, EX + "Doc")
        assert [f["word"] for f in profile.class_forms] == ["doc", ""]
