"""WP-215 task 5: the timings of the report (opt-in, slow):
`SPIKE_MEASURE=1 uv run --group spike pytest -q -s spikes/linkml/test_measure.py`."""

import json
import os

import pytest

pytest.importorskip("linkml", reason="spike dependency group: uv run --group spike")

from django.core.management import call_command  # noqa: E402
from linkml.validator import Validator  # noqa: E402
from linkml.validator.plugins import JsonschemaValidationPlugin  # noqa: E402

from core.models import Project  # noqa: E402
from core.services.record_validation import RecordValidator  # noqa: E402
from spikes.jsonld.compare import RecordFormats, timed  # noqa: E402
from spikes.linkml.compare import LinkmlProfile, kur_prefixes  # noqa: E402

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.skipif(not os.environ.get("SPIKE_MEASURE"), reason="spike measurement, run with SPIKE_MEASURE=1"),
]


def test_measure(no_network):
    call_command("seed_demo")
    formats = RecordFormats(Project.objects.get(slug="kur-example"))
    kur = LinkmlProfile(formats, kur_prefixes(formats))
    forms = {form["class"]: form for form in kur.content["class_forms"]}
    rows = list(formats.rows())
    largest, many = max(rows, key=lambda row: len(json.dumps(row[1]))), (rows * 40)[:1000]
    print(f"generate JSON Schema + SHACL + context: {kur.artefacts['rdf'].all('Objekt') * 1000:.0f} ms")
    validator = Validator(kur.schemas["json"], validation_plugins=[JsonschemaValidationPlugin(closed=True)])
    ours = {cls: RecordValidator(form["fields"]) for cls, form in forms.items()}

    def theirs(data, cls):
        return list(validator.iter_results(data, kur.names[cls]))

    theirs(largest[1], largest[2])  # the plugin builds its JSON Schema on first use
    lines = {
        "LinkML validator, largest record": timed(lambda: theirs(largest[1], largest[2]), 20),
        "LinkML validator, 1000 records": timed(lambda: [theirs(d, c) for _, d, c in many]),
        "today's structure schema, largest record": timed(
            lambda: list(ours[largest[2]].structure.iter_errors(largest[1])), 20
        ),
        "today's structure schema, 1000 records": timed(
            lambda: [list(ours[c].structure.iter_errors(d)) for _, d, c in many]
        ),
        "today's full check (with bindings), largest record": timed(lambda: ours[largest[2]].check(largest[1]), 5),
    }
    for name, seconds in lines.items():
        print(f"{name}: {seconds * 1000:.1f} ms")
