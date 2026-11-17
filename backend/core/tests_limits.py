"""WP-080 server limits: upload size (also against nginx and the import dialog), import and anonymous export throttles, client
identity behind proxies, list page cap, and the cached project-wide report and export (hits, invalidation, permission)."""

import re
from pathlib import Path

import pytest
from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from ninja.conf import settings as ninja_settings

from core.api.throttles import ANONYMOUS_EXPORTS, ANONYMOUS_SEARCH, IMPORTS
from core.models import Project
from core.services import record_export
from core.services.errors import TooLarge
from core.services.importers.rdf import RdfReader
from core.services.records import RecordService
from core.testing import client_for
from core.testing.vocabularies import GOOD, ttl, vocabulary
from core.testing.records import NAME

MB = 1024 * 1024
REPO = Path(__file__).resolve().parents[2]
IMPORT = "/api/projects/import/vocabulary"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Imports, exports and pyshacl never fetch (ADR-0018)."""


@pytest.fixture
def low_rates(monkeypatch):
    """Two requests per bucket instead of 30, so the third is the throttled one."""
    monkeypatch.setattr(IMPORTS, "num_requests", 2)
    monkeypatch.setattr(ANONYMOUS_EXPORTS, "num_requests", 2)
    monkeypatch.setattr(ANONYMOUS_SEARCH, "num_requests", 2)


def dry_run(client, slug="limits"):
    return client.post(
        IMPORT, {"slug": slug, "mode": "frozen", "dry_run": "true", "file": SimpleUploadedFile("v.ttl", ttl(GOOD))}
    )


# --- upload size -------------------------------------------------------------------------------------------------
def test_eleven_mb_upload_is_413_with_the_limit(world):
    users, _ = world
    big = SimpleUploadedFile("v.ttl", b"#" * (11 * MB))
    response = client_for("other", users).post(IMPORT, {"slug": "big", "mode": "frozen", "file": big})
    assert response.status_code == 413
    assert response.json() | {"detail": None} == {"detail": None, "code": "import.too_large", "params": {"max_mb": 10}}


def test_nine_mb_passes_the_size_check():
    RdfReader.check_size(9 * MB, settings.UPLOAD_MAX_BYTES)
    with pytest.raises(TooLarge):
        RdfReader.check_size(settings.UPLOAD_MAX_BYTES + 1, settings.UPLOAD_MAX_BYTES)


def test_proxy_and_dialog_agree_with_the_upload_limit():
    """nginx must let a too large file through to Django (our message, not its HTML 413); the dialog checks the same limit."""
    nginx = (REPO / "frontend" / "nginx.conf.template").read_text()
    assert int(re.search(r"client_max_body_size (\d+)m;", nginx).group(1)) * MB > settings.UPLOAD_MAX_BYTES
    limits = (REPO / "frontend" / "src" / "lib" / "limits.ts").read_text()
    assert int(re.search(r"UPLOAD_MAX_MB = (\d+)", limits).group(1)) * MB == settings.UPLOAD_MAX_BYTES


# --- import throttle ---------------------------------------------------------------------------------------------
def test_imports_are_throttled_per_user(world, low_rates):
    users, _ = world
    client = client_for("other", users)
    assert [dry_run(client).status_code for _ in range(2)] == [200, 200]
    response = dry_run(client)
    assert response.status_code == 429
    body = response.json()
    assert body["code"] == "throttle.too_many" and body["params"]["minutes"] >= 1 and int(response["Retry-After"]) >= 1
    assert dry_run(client_for("newbie", users)).status_code == 200  # another user keeps the own bucket


def test_editions_share_the_import_bucket(voc, low_rates):
    users, _ = voc
    client = client_for("owner", users)
    assert [dry_run(client).status_code for _ in range(2)] == [200, 200]
    upload = SimpleUploadedFile("v.ttl", vocabulary("2", {"a": "A"}))
    assert client.post("/api/projects/voc/import/edition", {"file": upload, "dry_run": "true"}).status_code == 429


def test_anonymous_imports_are_denied_before_any_throttle(world, low_rates):
    users, _ = world
    assert [dry_run(client_for("anonymous", users)).status_code for _ in range(3)] == [401, 401, 401]


# --- anonymous export throttle and client identity -----------------------------------------------------------------
@pytest.fixture
def public_doc(setup):
    users, doc = setup
    Project.objects.filter(pk=doc.pk).update(visibility="public")
    RecordService(doc, users["editor"]).create({NAME: "first"})
    return users, doc


def test_anonymous_exports_are_throttled_and_members_are_not(public_doc, low_rates):
    users, _ = public_doc
    anonymous = client_for("anonymous", users)
    urls = ("/api/projects/doc/shacl", "/api/projects/doc/export", "/api/projects/doc/shacl")
    assert [anonymous.get(url).status_code for url in urls] == [200, 200, 429]  # one bucket for every export
    assert anonymous.get("/api/projects/doc/export", REMOTE_ADDR="198.51.100.7").status_code == 200  # another client
    viewer = client_for("other", users)
    assert {viewer.get("/api/projects/doc/shacl").status_code for _ in range(3)} == {200}


def test_anonymous_searches_have_their_own_bucket_and_members_are_not_throttled(public_doc, low_rates):
    """WP-141 D5 (Q126): the record search across projects is throttled per client address for visitors without a session."""
    users, _ = public_doc
    anonymous = client_for("anonymous", users)
    search = "/api/records/search?q=first&class="
    assert anonymous.get("/api/projects/doc/export").status_code == 200  # the export bucket is another one
    assert [anonymous.get(search).status_code for _ in range(3)] == [200, 200, 429]
    assert anonymous.get(search).json()["code"] == "throttle.too_many"
    assert anonymous.get(search, REMOTE_ADDR="198.51.100.8").status_code == 200  # another client
    member = client_for("viewer", users)
    assert {member.get(search).status_code for _ in range(3)} == {200}


def test_no_proxies_by_default_ignores_the_forwarded_header(public_doc, low_rates):
    users, _ = public_doc
    assert settings.NINJA_NUM_PROXIES == 0 and ninja_settings.NUM_PROXIES == 0
    anonymous = client_for("anonymous", users)
    codes = [
        anonymous.get("/api/projects/doc/export", HTTP_X_FORWARDED_FOR=f"203.0.113.{i}").status_code for i in range(3)
    ]
    assert codes == [200, 200, 429]


def test_a_forged_forwarded_entry_gives_no_fresh_bucket_behind_two_proxies(public_doc, low_rates, monkeypatch):
    """Apache appends the client, nginx appends Apache: with NINJA_NUM_PROXIES=2 the client is the second entry from the end."""
    users, _ = public_doc
    monkeypatch.setattr(ninja_settings, "NUM_PROXIES", 2)
    anonymous = client_for("anonymous", users)

    def get(forged: str, client_ip="192.0.2.10"):
        header = f"{forged}, {client_ip}, 10.0.0.2"
        return anonymous.get(
            "/api/projects/doc/export", HTTP_X_FORWARDED_FOR=header, REMOTE_ADDR="172.18.0.3"
        ).status_code

    assert [get(f"203.0.113.{i}") for i in range(3)] == [200, 200, 429]
    assert get("203.0.113.99", client_ip="192.0.2.11") == 200  # a real other client


def test_the_throttle_never_stores_a_client_address(public_doc):
    """WP-080 review: expired rows of the database cache stay until it is full, so the key holds a hash, not the address."""
    users, _ = public_doc
    assert (
        client_for("anonymous", users).get("/api/projects/doc/export", REMOTE_ADDR="198.51.100.23").status_code == 200
    )
    with connection.cursor() as cursor:
        cursor.execute("SELECT cache_key FROM django_cache")
        keys = [row[0] for row in cursor.fetchall()]
    assert any("anonymous_exports" in key for key in keys) and not any("198.51.100.23" in key for key in keys)


# --- list page cap -----------------------------------------------------------------------------------------------
def test_page_size_is_capped_at_500(world):
    users, _ = world
    client = client_for("viewer", users)
    assert client.get("/api/projects/public-vocab/resources?limit=500").status_code == 200
    response = client.get("/api/projects/public-vocab/resources?limit=100000")
    assert response.status_code == 422 and ninja_settings.PAGINATION_MAX_LIMIT == 500


# --- cached report and export ------------------------------------------------------------------------------------
@pytest.fixture
def validations(monkeypatch):
    calls = []
    real = record_export.validate

    def counting(*args, **kwargs):
        calls.append(1)
        return real(*args, **kwargs)

    monkeypatch.setattr(record_export, "validate", counting)
    return calls


def test_report_is_cached_until_a_record_changes(public_doc, validations):
    users, doc = public_doc
    anonymous = client_for("anonymous", users)
    first = anonymous.get("/api/projects/doc/shacl").json()
    assert anonymous.get("/api/projects/doc/shacl").json() == first and len(validations) == 1
    assert (
        anonymous.get("/api/projects/doc/shacl?format=ttl").status_code == 200 and len(validations) == 2
    )  # own key per format
    doc.refresh_from_db()
    RecordService(doc, users["editor"]).create({NAME: "second"})
    after = anonymous.get("/api/projects/doc/shacl").json()
    assert len(validations) == 3 and len(after["results"]) > len(first["results"])


def test_export_is_cached_until_the_project_changes(public_doc):
    users, doc = public_doc
    anonymous = client_for("anonymous", users)
    first = anonymous.get("/api/projects/doc/export").content
    assert (
        cache.get(record_export.RecordExportService(Project.objects.get(pk=doc.pk)).cache_key("export", "ttl"))
        is not None
    )
    doc.refresh_from_db()
    doc.license = "https://creativecommons.org/licenses/by/4.0/"
    doc.save()
    second = anonymous.get("/api/projects/doc/export").content
    assert second != first and b"creativecommons.org/licenses/by/4.0" in second


@pytest.mark.parametrize("actor,expected", [("anonymous", 404), ("other", 404), ("viewer", 200)])
def test_cached_report_is_not_served_once_the_project_is_private(public_doc, validations, actor, expected):
    users, doc = public_doc
    for url in ("/api/projects/doc/shacl", "/api/projects/doc/export"):
        assert client_for("anonymous", users).get(url).status_code == 200  # now cached
    Project.objects.filter(pk=doc.pk).update(visibility="private")
    client = client_for(actor, users)
    for url in ("/api/projects/doc/shacl", "/api/projects/doc/export"):
        assert client.get(url).status_code == expected, url
    assert len(validations) == 1  # the member got the cached report
