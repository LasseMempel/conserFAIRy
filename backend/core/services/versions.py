"""Base versions of editable copies (ADR-0024): a write names the `updated_at` it was read at; a newer row refuses it (409)."""

from datetime import datetime


class BaseVersion:
    """Compares a stored `updated_at` with the one a client read. The API writes datetimes with millisecond precision
    (DjangoJSONEncoder), so the comparison runs at that precision."""

    @staticmethod
    def millis(moment: datetime) -> datetime:
        return moment.replace(microsecond=moment.microsecond // 1000 * 1000)

    @classmethod
    def matches(cls, stored: datetime, base: datetime) -> bool:
        return cls.millis(stored) == cls.millis(base)
