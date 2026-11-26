"""Shared input field types (ADR-0018). Extended by later packages (URIs, references)."""

import re
import unicodedata
from typing import Annotated

from pydantic import AfterValidator, Field, StringConstraints

from core.schemas.errors import CodedValueError

ORCID_PATTERN = r"^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$"
LANG_TAG = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")
_FORBIDDEN_CONTROL = {chr(c) for c in range(32)} - {"\n", "\t"} | {"\x7f"}
# Invisible format characters (category Cf: direction controls U+202A-U+202E and U+2066-U+2069, zero-width space, BOM, ...) can
# make one label look like another (S-12, WP-077 D1). Allowed: ZWNJ/ZWJ (needed in some scripts) and the soft hyphen.
_ALLOWED_FORMAT = {"\u200c", "\u200d", "\u00ad"}


def clean_text(value: str) -> str:
    value = unicodedata.normalize("NFC", value)
    if any(ch in _FORBIDDEN_CONTROL for ch in value):
        raise CodedValueError("text.control_characters", "control characters are not allowed")
    if any(unicodedata.category(ch) == "Cf" and ch not in _ALLOWED_FORMAT for ch in value):
        raise CodedValueError(
            "text.invisible_characters",
            "invisible characters (such as text direction marks or zero-width spaces) are not allowed",
        )
    return value


def _check_lang(value: str) -> str:
    if not LANG_TAG.fullmatch(value):
        raise CodedValueError("text.language_tag", "invalid language tag: '{tag}'", {"tag": value[:50]})
    return value


def _check_lang_map(value: dict[str, str]) -> dict[str, str]:
    for tag in value:
        _check_lang(tag)
    return value


SafeText = Annotated[str, StringConstraints(max_length=10_000), AfterValidator(clean_text)]
ShortText = Annotated[str, StringConstraints(max_length=500), AfterValidator(clean_text)]
LangTag = Annotated[str, AfterValidator(_check_lang)]
LangMap = Annotated[dict[str, ShortText], AfterValidator(_check_lang_map)]
LongLangMap = Annotated[dict[str, SafeText], AfterValidator(_check_lang_map)]


def _check_lang_list_map(value: dict[str, list[str]]) -> dict[str, list[str]]:
    for tag in value:
        _check_lang(tag)
    return value


def _check_http_uri(value: str) -> str:
    from urllib.parse import urlsplit

    parts = urlsplit(value)
    if parts.scheme not in ("http", "https") or not parts.netloc or any(ch.isspace() for ch in value):
        raise CodedValueError("text.http_uri", "not an absolute http(s) URI: '{value}'", {"value": value[:200]})
    return value


# ADR-0018 / Q45: an absolute IRI (scheme, then no whitespace, no RFC 3987-excluded characters, no controls). One rule for the record
# schemas (JSON Schema `pattern`, so the form's ajv and the backend's jsonschema agree) and the `uri` field check.
# Python and JS must read it the same: whitespace is listed explicitly (`\s` differs, e.g. U+FEFF, U+0085), and the end is `(?![\s\S])`
# because Python's `$` also matches before a trailing newline.
IRI_PATTERN = (
    r"^[A-Za-z][A-Za-z0-9+.\-]*:"
    r'[^\u0000-\u0020\u007f-\u00a0<>"{}|\\^`\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+(?![\s\S])'
)
_IRI = re.compile(IRI_PATTERN)


def is_iri(value: str) -> bool:
    return len(value) <= 2000 and bool(_IRI.fullmatch(value))


# Schemes that run or embed content instead of naming a thing (ADR-0018): never an address.
NOT_ADDRESSES = frozenset({"about", "blob", "data", "file", "javascript", "vbscript"})


def _check_address(value: str) -> str:
    """An address of any scheme (Q182): http(s) as `HttpUri`, others (`tag:`, `urn:` …) as an IRI with something after the
    scheme, never one of `NOT_ADDRESSES`."""
    scheme, _, rest = value.partition(":")
    if scheme.lower() in ("http", "https"):
        return _check_http_uri(value)
    if not rest or not is_iri(value) or scheme.lower() in NOT_ADDRESSES:
        raise CodedValueError("text.address", "not an address: '{value}'", {"value": value[:200]})
    return value


HttpUri = Annotated[str, StringConstraints(max_length=2000), AfterValidator(_check_http_uri)]
Address = Annotated[str, StringConstraints(max_length=2000), AfterValidator(_check_address)]
LangListMap = Annotated[dict[str, list[SafeText]], AfterValidator(_check_lang_list_map)]
LocalId = Annotated[str, StringConstraints(min_length=1, max_length=2000, pattern=r"^\S+$")]
Orcid = Annotated[str, Field(pattern=ORCID_PATTERN)]


def without_code(label: str) -> str:
    """A class label without a leading code such as `E22 ` (plain language, ADR-0023)."""
    return re.sub(r"^[A-Za-z]{1,3}\d+[a-z]?[\s_.]+", "", label.strip())
