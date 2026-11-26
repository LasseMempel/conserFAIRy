"""Shared base of the seed commands (WP-014, WP-015): import a file as a public project without owner (Q4, Q18)."""

from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from pydantic import TypeAdapter, ValidationError

from core.models import Membership, Project
from core.schemas.fields import HttpUri
from core.services.errors import ServiceError
from core.services.importers.base import ProjectImportService
from core.services.importers.rdf import RdfReader


class SeedCommand(BaseCommand):
    """Subclasses set `service`, `modes` and `summary`. Idempotent: an existing slug or seed of the same file is left alone."""

    service: type[ProjectImportService]
    modes: tuple[str, ...]

    def summary(self, report: dict) -> str:
        raise NotImplementedError

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--slug", required=True)
        parser.add_argument("--mode", choices=self.modes, default="frozen")
        parser.add_argument("--namespace", default=None)
        parser.add_argument("--visibility", choices=["public", "private"], default="public")  # seeds are public (Q18)
        parser.add_argument("--license", default=None, help="License URI when the file states none")
        parser.add_argument(
            "--addresses",
            choices=["file", "conserfairy"],
            default=None,
            help="continued vocabularies and ontologies only",
        )

    def seeded_as(self, content: bytes, filename: str, mode: str) -> Project | None:
        """A seed (project without owner) that already holds the file's project URI (WP-072 D7). Projects with an owner never
        stop a seed: anyone can import a file with someone else's URI."""
        uri = self.service().map(RdfReader().read(content, filename), mode).source_uri
        if not uri:
            return None
        return Project.objects.filter(uri=uri).exclude(memberships__role=Membership.Role.OWNER).order_by("pk").first()

    def handle(
        self,
        file: str,
        slug: str,
        mode: str,
        namespace: str | None,
        visibility: str,
        license: str | None = None,
        addresses: str | None = None,
        **options,
    ):
        if license is not None:
            try:  # validated like a `dcterms:license` of the file (ADR-0018)
                license = str(TypeAdapter(HttpUri).validate_python(license))
            except ValidationError:
                raise CommandError(f"--license {license[:60]!r} is not a web address (http or https).") from None
        path = Path(file)
        try:
            content = path.read_bytes()
            existing = self.seeded_as(content, path.name, mode)
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        if existing is not None:
            self.stdout.write(f"{path.name} is already seeded as {existing.slug!r}; nothing to do.")
            return
        if Project.objects.filter(slug=slug).exists():
            self.stdout.write(f"Project {slug!r} exists; nothing to do.")
            return
        try:
            _, report = self.service().run(
                content, path.name, slug, mode, namespace, visibility, license=license, addresses=addresses
            )
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        self.stdout.write(f"Imported {self.summary(report)} into {slug!r} ({mode}, version {report['version']}).")
        if report["dropped_literal_links"]:
            self.stdout.write(f"Dropped {len(report['dropped_literal_links'])} literal links (see the import report).")
