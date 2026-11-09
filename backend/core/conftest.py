import socket

import pytest

from core.testing import build_world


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
