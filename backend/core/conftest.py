import pytest

from core.testing import build_world


@pytest.fixture
def world(db):
    """(users, projects): every role in a private and a public vocabulary project."""
    return build_world()
