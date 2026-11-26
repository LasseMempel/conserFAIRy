"""WP-225 (Q183, Q184, ADR-0011): the codes a file gives its entries are kept as stored codes, also on entries moved to conserFAIRy
addresses; unique per project, fixed once stored, avoided by minting."""

import random

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from core.models import Project, Resource
from core.services.errors import Conflict, Invalid
from core.services.identifiers import STRICT, NotationGenerator
from core.services.importers.vocabulary import VocabularyImportService
from core.services.resources import ResourceService
from core.testing import client_for

EX = "https://example.org/voc/"
HEAD = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/voc/> .
<https://example.org/voc> a skos:ConceptScheme ; dcterms:title "V"@en ; owl:versionInfo "1" ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> .
"""


def ttl(*concepts: str) -> bytes:
    return (HEAD + "\n".join(concepts)).encode()


def concept(name: str, code: str | None = None, extra: str = "") -> str:
    notation = f' ; skos:notation "{code}"' if code else ""
    return f'ex:{name} a skos:Concept ; skos:prefLabel "{name}"@en{notation}{extra} .'


CODED = ttl(concept("a", "a-1"), concept("b", "a-2", " ; skos:broader ex:a"))


def run(user, content=CODED, addresses="conserfairy", mode="continued", **kwargs):
    return VocabularyImportService(user).run(content, "v.ttl", "coded", mode, addresses=addresses, **kwargs)


def by_old(project: Project) -> dict[str, Resource]:
    return {r.data["exactMatch"][-1]["uri"]: r for r in project.resources.all()}


class TestImport:
    def test_moved_entries_keep_the_file_codes_and_get_minted_addresses(self, world):
        project, report = run(world[0]["other"])
        a, b = (by_old(project)[EX + k] for k in "ab")
        assert STRICT.fullmatch(a.local_id) and (a.data["notation"], b.data["notation"]) == ("a-1", "a-2")
        assert b.data["broader"] == {"ref": a.local_id}
        assert report["codes"] == {"kept": 2, "repeated": [], "repeated_total": 0, "unusual": [], "unusual_total": 0}
        assert report["addresses"][0] == {"old": EX + "a", "notation": a.local_id, "file_code": "a-1"}
        assert project.import_report["codes"]["kept"] == 2

    def test_conserfairy_codes_drop_the_file_codes(self, world):
        project, report = run(world[0]["other"], codes="conserfairy")
        assert all("notation" not in r.data for r in project.resources.all()) and "codes" not in report

    @pytest.mark.parametrize("addresses", ["file", "conserfairy"])
    def test_a_repeated_code_is_stored_on_none_of_its_entries(self, world, addresses):
        content = ttl(concept("a", "x"), concept("b", "x"), concept("c", "c-1"))
        project, report = run(world[0]["other"], content, addresses)
        codes = sorted(r.data.get("notation", "-") for r in project.resources.all())
        assert codes == ["-", "-", "c-1"]
        assert (report["codes"]["kept"], report["codes"]["repeated"], report["codes"]["repeated_total"]) == (
            1,
            ["x"],
            1,
        )

    def test_a_code_equal_to_another_entry_s_address_is_not_stored(self, world):
        content = ttl(concept("a", EX + "b"), concept("b"))
        project, report = run(world[0]["other"], content, "file")
        assert "notation" not in project.resources.get(local_id=EX + "a").data
        assert report["codes"]["repeated"] == [EX + "b"]

    def test_unusual_codes_are_reported_and_kept(self, world):
        project, report = run(world[0]["other"], ttl(concept("a", "Ä 1"), concept("b", "b-1")))
        assert report["codes"]["unusual"] == ["Ä 1"] and report["codes"]["unusual_total"] == 1
        assert by_old(project)[EX + "a"].data["notation"] == "Ä 1"

    def test_minting_skips_the_file_codes(self, world, monkeypatch):
        """The generator first proposes the file's code (a valid notation), then another one."""
        content = ttl(concept("a", "ABCDEF"), concept("b", "b-1"))
        proposals = iter(["ABCDEF", "GHJKLM", "NPQRST"])
        monkeypatch.setattr(NotationGenerator, "_candidate", lambda self: next(proposals))
        project, _ = run(world[0]["other"], content)
        moved = by_old(project)
        assert {r.local_id for r in moved.values()} == {"GHJKLM", "NPQRST"}
        assert moved[EX + "a"].data["notation"] == "ABCDEF"

    def test_a_frozen_file_reports_its_codes_too(self, world):
        _, report = run(world[0]["other"], addresses=None, mode="frozen")
        assert report["codes"]["kept"] == 2


class TestChoice:
    @pytest.mark.parametrize(("mode", "addresses"), [("continued", "file"), ("frozen", None)])
    def test_refused_without_conserfairy_addresses(self, world, mode, addresses):
        with pytest.raises(Invalid) as error:
            run(world[0]["other"], addresses=addresses, mode=mode, codes="file")
        assert (error.value.code, error.value.field) == ("import.codes_mode", "codes")

    def upload(self, client, **fields):
        data = {"slug": "api-coded", "mode": "continued", **fields, "file": SimpleUploadedFile("v.ttl", CODED)}
        return client.post("/api/projects/import/vocabulary", data)

    def test_api_takes_the_choice(self, world):
        client = client_for("other", world[0])
        response = self.upload(client, addresses="conserfairy", codes="conserfairy")
        assert response.status_code == 201 and "codes" not in response.json()["report"]
        assert self.upload(client, slug="x", addresses="conserfairy", codes="elsewhere").status_code == 422

    def test_api_refuses_codes_with_file_addresses(self, world):
        response = self.upload(client_for("other", world[0]), addresses="file", codes="file")
        assert (response.status_code, response.json()["code"]) == (422, "import.codes_mode")

    def test_api_denies_anonymous(self, world):
        assert self.upload(client_for("anonymous", world[0]), addresses="conserfairy").status_code == 401


class TestFixed:
    @pytest.mark.parametrize("addresses", ["file", "conserfairy"])
    def test_an_edit_cannot_change_a_stored_code(self, world, addresses):
        user = world[0]["other"]
        project, _ = run(user, addresses=addresses)
        entry = project.resources.get(data__notation="a-1")
        service = ResourceService(project, user)
        with pytest.raises(Conflict) as error:
            service.update(entry.local_id, {**entry.data, "notation": "a-9"})
        assert error.value.code == "resource.notation_fixed"
        data = {key: value for key, value in entry.data.items() if key != "notation"}
        assert service.update(entry.local_id, data).data["notation"] == "a-1"  # leaving it out keeps it

    def test_a_kept_uri_without_a_code_gets_none(self, world):
        user = world[0]["other"]
        project, _ = run(user, ttl(concept("a")), addresses="file")
        with pytest.raises(Conflict):
            ResourceService(project, user).update(EX + "a", {"prefLabel": {"en": "a"}, "notation": "new"})


class TestMinting:
    def test_claim_and_generate_avoid_a_stored_code(self, world):
        user = world[0]["other"]
        project, _ = run(user, ttl(concept("a", "ABCDEF")), addresses="file")
        with pytest.raises(Conflict) as error:
            NotationGenerator().claim(project, "ABCDEF")
        assert error.value.code == "resource.exists"
        rng = random.Random(0)
        first = NotationGenerator(random.Random(0))._candidate()
        Resource.objects.filter(project=project).update(data={"notation": first})
        assert NotationGenerator(rng).generate(project) != first

    def test_batch_avoids_reserved_notations(self, monkeypatch):
        proposals = iter(["ABCDEF", "ABCDEF", "GHJKLM"])
        monkeypatch.setattr(NotationGenerator, "_candidate", lambda self: next(proposals))
        assert NotationGenerator().batch(1, {"ABCDEF"}) == ["GHJKLM"]
