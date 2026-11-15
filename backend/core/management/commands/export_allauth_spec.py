"""Write allauth's headless OpenAPI spec to a file (make api, WP-004); no running server needed."""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.test import Client
from django.urls import reverse


class Command(BaseCommand):
    help = "Export the allauth headless OpenAPI specification as JSON."

    def add_arguments(self, parser):
        parser.add_argument("--output", required=True)

    def handle(self, *args, output: str, **options):
        # The spec is served by allauth itself, only in DEBUG (HEADLESS_SERVE_SPECIFICATION, WP-081); read it in-process.
        if not settings.HEADLESS_SERVE_SPECIFICATION:
            raise CommandError("The allauth spec is only served with DEBUG=True (backend/.env).")
        response = Client(SERVER_NAME="127.0.0.1").get(reverse("headless:openapi_json"))
        if response.status_code != 200:
            raise CommandError(f"allauth spec not available (HTTP {response.status_code}).")
        spec = json.loads(response.content)
        Path(output).write_text(json.dumps(spec, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")
        self.stdout.write(f"Wrote {output}")
