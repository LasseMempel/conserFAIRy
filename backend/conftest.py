import pytest
from django.core.management import call_command


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    """The test database gets the table of the configured database cache (WP-080 D4), as the entrypoint does in the stack."""
    with django_db_blocker.unblock():
        call_command("createcachetable")
