"""Shared input field types (ADR-0018). Extended by later packages (URIs, references)."""
import re
import unicodedata
from typing import Annotated

from pydantic import AfterValidator, StringConstraints

LANG_TAG = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")
_FORBIDDEN_CONTROL = {chr(c) for c in range(32)} - {"\n", "\t"} | {"\x7f"}


def _clean_text(value: str) -> str:
    value = unicodedata.normalize("NFC", value)
    if any(ch in _FORBIDDEN_CONTROL for ch in value):
        raise ValueError("control characters are not allowed")
    return value


def _check_lang(value: str) -> str:
    if not LANG_TAG.match(value):
        raise ValueError(f"invalid language tag: {value!r}")
    return value


def _check_lang_map(value: dict[str, str]) -> dict[str, str]:
    for tag in value:
        _check_lang(tag)
    return value


SafeText = Annotated[str, StringConstraints(max_length=10_000), AfterValidator(_clean_text)]
ShortText = Annotated[str, StringConstraints(max_length=500), AfterValidator(_clean_text)]
LangTag = Annotated[str, AfterValidator(_check_lang)]
LangMap = Annotated[dict[str, ShortText], AfterValidator(_check_lang_map)]
LongLangMap = Annotated[dict[str, SafeText], AfterValidator(_check_lang_map)]
