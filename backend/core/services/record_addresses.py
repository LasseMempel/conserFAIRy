"""Record addresses `<word>/<id>` (WP-148 D6, D13; ADR-0028 § 2).

The id is the value of the class form's identifier field, normalised to URI-safe characters, else a UUID4. Normalisation cannot
produce `..`, empty segments or characters outside `A–Z a–z 0–9 . _ ~ -` (ADR-0018: URIs are built from validated parts only).
"""

import re
import uuid

ID_MAX = 200
UNSAFE = re.compile(r"[^A-Za-z0-9._~-]+")
DOTS = re.compile(r"\.{2,}")
# A record address as a path parameter: an optional word (`core.schemas.words`) and one id segment.
ADDRESS_PATTERN = r"^(?:[a-z0-9-]{1,40}/)?[A-Za-z0-9._~-]{1,200}$"
# With an empty word an id must not be one of the fixed routes below `records/`.
RESERVED = frozenset({"schema", "identifiers"})


class RecordAddress:
    @staticmethod
    def normalise(value) -> str | None:
        """The id for an identifier value: each run of unsafe characters → `-`, runs of `.` → `.`, `-`/`.` trimmed at both ends,
        at most 200 characters; None for an empty result or a value that is not a single text or number."""
        if isinstance(value, bool) or not isinstance(value, str | int | float):
            return None
        text = DOTS.sub(".", UNSAFE.sub("-", str(value))).strip("-.")
        return text[:ID_MAX].strip("-.") or None

    @staticmethod
    def identifier(data: dict, key_path: str | None):
        """The value at the identifier field's record key path (`/`-joined keys); a field with inner steps keeps it under `@value`."""
        value = data
        for key in (key_path or "").split("/") if key_path else []:
            value = value.get(key) if isinstance(value, dict) else None
        return value.get("@value") if isinstance(value, dict) else value

    @classmethod
    def build(cls, word: str, identifier_field: str | None, data: dict) -> str:
        found = cls.normalise(cls.identifier(data, identifier_field)) if identifier_field else None
        ident = found or str(uuid.uuid4())
        return f"{word}/{ident}" if word else ident

    @staticmethod
    def reserved(local_id: str) -> bool:
        return local_id in RESERVED
