"""Install the invented example documentation project (WP-026) from `fixtures/examples/kur-example.json`."""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import Organisation, Project
from core.services.errors import ServiceError
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService


class ExampleRecords:
    """Creates the example's records in file order, each on its page (`class` = the class IRI of
    its class form, absent: the default).
    A record with a `key` can be referenced before its notation is known (generated, ADR-0031): `{"ref": "#key"}` becomes it."""

    def __init__(self, records: RecordService):
        self.records = records
        self.addresses: dict[str, str] = {}

    def create(self, entries: list[dict]) -> list:
        classes = self.records.profile().forms
        created = []
        for entry in entries:
            if entry.get("class") and entry["class"] not in classes:
                raise CommandError(f"The form has no page for {entry['class']!r}.")
            record = self.records.create(self.resolve(entry["data"]), entry.get("class"))
            if entry.get("key"):
                self.addresses[entry["key"]] = record.local_id
            created.append(record)
        return created

    def resolve(self, value):
        if isinstance(value, list):
            return [self.resolve(v) for v in value]
        if not isinstance(value, dict):
            return value
        ref = value.get("ref")
        if isinstance(ref, str) and ref.startswith("#"):
            if ref[1:] not in self.addresses:
                raise CommandError(f"{ref} names no earlier record of the example.")
            return {**value, "ref": self.addresses[ref[1:]]}
        return {k: self.resolve(v) for k, v in value.items()}


class Command(BaseCommand):
    help = (
        "Create the public example documentation project with its records (no owner, Q4); the records are validated like in the app. "
        "Idempotent: an existing project is left alone. Needs the form named in the file (seed_profile) and, if the file names "
        "one, the organisation (seed_demo)."
    )

    def add_arguments(self, parser):
        parser.add_argument("--file", default=None, help="Default: <FIXTURES_DIR>/examples/kur-example.json")

    def handle(self, file: str | None, **options):
        path = Path(file) if file else settings.FIXTURES_DIR / "examples" / "kur-example.json"
        example = json.loads(path.read_text(encoding="utf-8"))
        meta = example["project"]
        if Project.objects.filter(slug=meta["slug"]).exists():
            self.stdout.write(f"Project {meta['slug']!r} exists; nothing to do.")
            return
        if not Project.objects.filter(
            slug=meta["form"]["project"]
        ).exists():  # the seed was loaded under another short name
            self.stdout.write(f"Form {meta['form']['project']!r} is not loaded under this name; nothing to do.")
            return
        organisation = (
            Organisation.objects.filter(segment=meta["organisation"]).first() if meta.get("organisation") else None
        )
        if meta.get("organisation") and organisation is None:
            self.stdout.write(f"Organisation {meta['organisation']!r} does not exist; nothing to do.")
            return
        try:
            with transaction.atomic():
                project = ProjectService(None).create(
                    {
                        "slug": meta["slug"],
                        "kind": Project.Kind.DOCUMENTATION,
                        "title": meta["title"],
                        "description": meta.get("description", {}),
                        "visibility": Project.Visibility.PUBLIC,
                    }
                )
                if organisation is not None:
                    # ProjectService.create takes an organisation only from a logged-in member (C6); seeds have no user (Q4,
                    # Q154 c), so the seed sets it in the same transaction, before any record has an address (ADR-0026 C4).
                    project.organisation = organisation
                    project.save(update_fields=["organisation"])
                ProfileService().pin(project, meta["form"]["project"], meta["form"]["version"])
                created = ExampleRecords(RecordService(project)).create(example["records"])
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        issues = sum(len(record.issues) for record in created)
        self.stdout.write(f"Created {meta['slug']!r} with {len(created)} records ({issues} hints).")
