"""Install the invented example documentation project (WP-026) from `fixtures/examples/kur-example.json`."""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import Project
from core.services.errors import ServiceError
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService


class Command(BaseCommand):
    help = (
        "Create the public example documentation project with its records (no owner, Q4); the records are validated like in the app. "
        "Idempotent: an existing project is left alone. Needs the form named in the file (seed_profile)."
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
                ProfileService().pin(project, meta["form"]["project"], meta["form"]["version"])
                records = RecordService(project)
                created = [records.create(data) for data in example["records"]]
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        issues = sum(len(record.issues) for record in created)
        self.stdout.write(f"Created {meta['slug']!r} with {len(created)} records ({issues} hints).")
