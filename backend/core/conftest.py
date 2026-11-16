"""Fixtures shared by the `core` test modules. Their data and helpers live in `core/testing/` (WP-147)."""

import socket

import pytest

from core.models import Membership, Project
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.resources import ResourceService
from core.testing import build_world
from core.testing.profiles import ONTOLOGY, import_profile
from core.testing.records import things_project
from core.testing.vocabularies import NS, vocabulary


@pytest.fixture
def world(db):
    """(users, projects): every role in a private and a public vocabulary project."""
    return build_world()


@pytest.fixture
def no_network(monkeypatch):
    """Blocks the network; any attempt is recorded and fails the test (ADR-0018: parsers never fetch)."""
    attempts = []

    def blocked(*args, **kwargs):
        attempts.append(args)
        raise OSError("network access is blocked in tests")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)
    yield attempts
    assert attempts == [], f"network access attempted: {attempts}"


@pytest.fixture
def ontology(world):
    """The small public ontology `onto` (release 1.0), frozen."""
    users, _ = world
    project, _ = OntologyImportService(users["owner"]).run(
        ONTOLOGY.encode(), "o.ttl", "onto", "frozen", visibility="public"
    )
    return project


@pytest.fixture
def setup(world, ontology):
    """A public profile `prof` (base release 0.1) and a private documentation project `doc` with every role, pinned to it.
    Some modules define their own `setup`; theirs wins there."""
    users, _ = world
    import_profile(users["owner"], slug="prof", mode="continued", visibility="public")
    doc = Project.objects.create(slug="doc", kind="documentation", title={"en": "Doc"})
    for name in ("viewer", "contributor", "editor", "owner"):
        Membership.objects.create(project=doc, user=users[name], role=name)
    ProfileService(users["owner"]).pin(doc, "prof", "0.1")
    doc.refresh_from_db()
    return users, doc


@pytest.fixture
def things(world, ontology):
    """(users, `things`): a private documentation project pinned to the two class forms Object + Intervention (WP-148)."""
    return world[0], things_project(world[0], ontology)


@pytest.fixture
def voc(world):
    """A frozen vocabulary `voc` (version 1: a, b, c) with every role."""
    users, _ = world
    project, _ = VocabularyImportService(users["owner"]).run(
        vocabulary("1", {"a": "A", "b": "B", "c": "C"}), "v.ttl", "voc", "frozen"
    )
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=project, user=users[role], role=role)
    return users, project


@pytest.fixture
def vocab(world, settings):
    """A public platform vocabulary `thes` with two concepts (Rost, Korrosion below it), not released."""
    settings.BASE_URI = NS
    users, _ = world
    project = ProjectService(users["owner"]).create(
        {"slug": "thes", "kind": "vocabulary", "title": {"en": "Thesaurus"}, "visibility": "public"}
    )
    service = ResourceService(project, users["owner"])
    service.create("skos:Concept", "RSTXXX", {"prefLabel": {"de": "Rost"}})
    service.create("skos:Concept", "KRRSNX", {"prefLabel": {"de": "Korrosion"}, "broader": {"ref": "RSTXXX"}})
    return users, project, service
