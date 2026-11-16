"""Class form words: the naming area of record addresses `<word>/<id>` (WP-148 D6, ADR-0028 § 2)."""

import re
from typing import Annotated

from pydantic import AfterValidator, Field

from core.schemas.errors import CodedValueError
from core.schemas.fields import without_code

WORD_MAX = 40
WORD = re.compile(r"[a-z0-9-]*")


def _uri_safe(value: str) -> str:
    if not WORD.fullmatch(value):
        raise CodedValueError("profile.word_invalid", "a word has only a-z, 0-9 and -")
    return value


Word = Annotated[str, Field(max_length=WORD_MAX), AfterValidator(_uri_safe)]


def word_for(label: str) -> str:
    """Default word of a class form (D6): the class label as a URI-safe word, without a leading code."""
    return re.sub(r"[^a-z0-9]+", "-", without_code(label).lower()).strip("-")[:WORD_MAX].strip("-")
