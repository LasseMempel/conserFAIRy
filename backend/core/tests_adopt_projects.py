"""`manage.py adopt_projects`: a seeded project gets an owner and an organisation that owner administers."""

import pytest
from django.core.management import CommandError, call_command
from django.utils import timezone

from core.models import Membership, Organisation, OrganisationMembership, Project, Resource
from core.testing import ORCID, make_user


@pytest.fixture
def setup(db):
    admin, stranger = make_user("owner"), make_user("other")
    gdke = Organisation.objects.create(segment="gdke", name={"en": "GDKE"}, verified_at=timezone.now())
    OrganisationMembership.objects.create(organisation=gdke, user=admin, role="admin")
    seed = Project.objects.create(slug="seed", kind="vocabulary", title={"en": "seed"})
    return admin, stranger, gdke, seed


def test_the_admin_owns_the_seed_and_it_moves_into_the_organisation(setup):
    admin, _, gdke, seed = setup
    call_command("adopt_projects", "seed", owner=ORCID["owner"], organisation="gdke")
    call_command("adopt_projects", "seed", owner=ORCID["owner"], organisation="gdke")  # idempotent
    seed.refresh_from_db()
    assert seed.organisation == gdke
    assert list(seed.memberships.values_list("user", "role")) == [(admin.pk, Membership.Role.OWNER)]


@pytest.mark.parametrize(
    ("orcid", "slug", "message"),
    [
        ("other", "seed", "no admin"),  # not an admin of the organisation
        ("owner", "missing", "No project"),
        (None, "seed", "No user"),  # never logged in
    ],
)
def test_refused_without_changing_anything(setup, orcid, slug, message):
    _, _, _, seed = setup
    with pytest.raises(CommandError, match=message):
        call_command(
            "adopt_projects", slug, owner=ORCID[orcid] if orcid else "0000-0000-0000-9999", organisation="gdke"
        )
    seed.refresh_from_db()
    assert seed.organisation is None and not seed.memberships.exists()


def test_a_project_of_another_organisation_is_refused(setup):
    _, _, _, seed = setup
    seed.organisation = Organisation.objects.create(segment="else", name={"en": "Else"}, verified_at=timezone.now())
    seed.save()
    with pytest.raises(CommandError, match="another organisation"):
        call_command("adopt_projects", "seed", owner=ORCID["owner"], organisation="gdke")
    assert not seed.memberships.exists()  # one transaction


@pytest.mark.parametrize(("namespace", "moved"), [(None, False), ("https://example.org/seed/", True)])
def test_a_project_with_entries_moves_only_with_its_own_namespace(setup, namespace, moved):
    """Entries of a derived namespace would change their addresses (ADR-0026 C4)."""
    _, _, gdke, seed = setup
    seed.namespace = namespace
    seed.save()
    Resource.objects.create(project=seed, type="concept", local_id="c1", data={})
    if moved:
        call_command("adopt_projects", "seed", owner=ORCID["owner"], organisation="gdke")
    else:
        with pytest.raises(CommandError, match="already has entries"):
            call_command("adopt_projects", "seed", owner=ORCID["owner"], organisation="gdke")
    seed.refresh_from_db()
    assert (seed.organisation == gdke) is moved
