"""WP-214 task 4: the measurements of the report (opt-in, `SPIKE_MEASURE=1`; slow)."""

import os

import pytest
from django.core.management import call_command

from core.models import Project
from spikes.jsonld.compare import RecordFormats
from spikes.jsonld.measure import Benchmark

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.skipif(not os.environ.get("SPIKE_MEASURE"), reason="spike measurement, run with SPIKE_MEASURE=1"),
]


def test_measure(no_network):
    call_command("seed_demo")
    for measurement in Benchmark(RecordFormats(Project.objects.get(slug="kur-example"))).run():
        print(measurement.line())
