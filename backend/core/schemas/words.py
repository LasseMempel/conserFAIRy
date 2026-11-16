"""Class form words: the naming area of record addresses `<word>/<id>` (WP-148 D6, ADR-0028 § 2); never empty (Q117)."""

import re
from typing import Annotated

from pydantic import AfterValidator, Field

from core.schemas.errors import CodedValueError
from core.schemas.fields import without_code
from core.services.profile_tree import local_name

WORD_MAX = 40
WORD = re.compile(r"[a-z0-9-]*")
RESERVED_WORDS = frozenset({"new"})  # `records/new/<word>` starts a record


def _uri_safe(value: str) -> str:
    if not value:
        raise CodedValueError("profile.word_missing", "every class form needs a word")
    if value in RESERVED_WORDS:
        raise CodedValueError("profile.word_reserved", "the word {word} is reserved", {"word": value})
    if not WORD.fullmatch(value):
        raise CodedValueError("profile.word_invalid", "a word has only a-z, 0-9 and -")
    return value


Word = Annotated[str, Field(max_length=WORD_MAX), AfterValidator(_uri_safe)]


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", without_code(text).lower()).strip("-")[:WORD_MAX].strip("-")


def word_for(label: str, class_uri: str = "") -> str:
    """Default word of a class form: the class label without a leading code as a URI-safe word, else the class's local name,
    else `class`."""
    return _slug(label) or _slug(local_name(class_uri)) or "class"


def free_word(word: str, taken: set) -> str:
    """`word`, or `word-2`, `word-3` … (cut to WORD_MAX) while it is taken or reserved."""
    candidate, n = word, 1
    while candidate in taken or candidate in RESERVED_WORDS:
        n += 1
        suffix = f"-{n}"
        candidate = word[: WORD_MAX - len(suffix)].rstrip("-") + suffix
    return candidate
