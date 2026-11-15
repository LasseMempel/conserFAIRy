"""Shared helper for row-lock tests (ADR-0024 A4): whether a second transaction waits for the first."""

import threading

from django.db import connection, transaction


def second_waits(first, second) -> tuple[bool, object]:
    """Runs `first` in an open transaction of this thread, then `second` in its own thread and transaction.
    Returns (whether `second` was still blocked while the first transaction was open, its result or exception)."""
    outcome = {}

    def run():
        try:
            outcome["value"] = second()
        except Exception as exc:  # noqa: BLE001 - the outcome is asserted by the caller
            outcome["value"] = exc
        finally:
            connection.close()

    with transaction.atomic():
        first()
        thread = threading.Thread(target=run)
        thread.start()
        thread.join(0.5)
        blocked = thread.is_alive()
    thread.join(5)
    return blocked, outcome.get("value")
