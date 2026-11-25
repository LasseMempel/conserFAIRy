"""Pure value helpers shared by the record validator, the record RDF writer and the SHACL writer (WP-076, audit 05 #1): both
reports read a value the same way, so they cannot drift.

`lexical(value, datatype)` is the one rule for literals: the lexical form a value has in its datatype, or None when it does not
fit (the validator warns `value.format`, the writer falls back to plain text, SHACL reports the datatype).
"""

import re
from datetime import date
from decimal import Decimal, InvalidOperation

from core.services.profile_tree import TreeNode

XSD = "http://www.w3.org/2001/XMLSchema#"
XSD_STRING = XSD + "string"
XSD_BOOLEAN = XSD + "boolean"
XSD_DECIMAL = XSD + "decimal"
XSD_INTEGER = XSD + "integer"
XSD_DATE = XSD + "date"
XSD_GYEAR = XSD + "gYear"

ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
GYEAR = re.compile(r"^-?\d{4}$")
NUMBER_TEXT = re.compile(r"^[+-]?(\d+(\.\d*)?|\.\d+)$")  # the lexical space of xsd:decimal (no exponent, no comma)


def escape_key(key) -> str:
    """One JSON pointer token (RFC 6901)."""
    return str(key).replace("~", "~0").replace("/", "~1")


def pointer(parts) -> str:
    return "".join("/" + escape_key(p) for p in parts)


def is_empty(value, node: TreeNode | None = None) -> bool:
    """No value: None, `""`, a list of only empty entries, or `{}` where the step holds a field's own value (a field with inner
    steps and nothing in it, AUDIT-13). `{}` of a section or an intermediate step is a thing whose parts are missing."""
    if isinstance(value, list):
        return all(is_empty(entry, node) for entry in value)
    holds_value = node is None or (node.field is not None and not node.section)
    return value is None or value == "" or (value == {} and holds_value)


def is_iso_date(value) -> bool:
    if not isinstance(value, str) or not ISO_DATE.fullmatch(value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def is_number(value) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _decimal_text(number: Decimal) -> str:
    """Canonical decimal: no exponent, no trailing zeros (`1.30` → `1.3`, `1.0` → `1`, `10` stays `10`)."""
    text = format(number, "f")
    return text.rstrip("0").rstrip(".") if "." in text else text


def _number_lexical(number: Decimal, datatype: str) -> str | None:
    if datatype == XSD_INTEGER:
        return str(int(number)) if number == number.to_integral_value() else None
    return _decimal_text(number)


def lexical(value, datatype: str | None) -> str | None:
    """The lexical form of `value` in `datatype`, or None when it does not fit. Plain text (no datatype or xsd:string) always fits;
    a datatype outside this list never does (there is nothing to check it with)."""
    if datatype in (None, XSD_STRING):
        return value if isinstance(value, str) else None
    if datatype == XSD_BOOLEAN:
        return ("true" if value else "false") if isinstance(value, bool) else None
    if datatype in (XSD_DECIMAL, XSD_INTEGER):
        return _number_lexical(Decimal(str(value)), datatype) if is_number(value) else None
    if datatype == XSD_DATE:
        return value if is_iso_date(value) else None
    if datatype == XSD_GYEAR:
        return value if isinstance(value, str) and GYEAR.fullmatch(value) else None
    return None


def number_option(text: str, datatype: str | None) -> str | None:
    """The canonical form of a number option (`"1.0"` → `"1"` in a whole-number field, `"1.30"` → `"1.3"`), or None when it is
    not a number of the field's type (`"1.3"` or `"1,3"` in a whole-number field): options are never rounded (WP-076 D3)."""
    if not NUMBER_TEXT.fullmatch(text.strip()):
        return None
    try:
        number = Decimal(text.strip())
    except InvalidOperation:
        return None
    return _number_lexical(number, datatype or XSD_DECIMAL)
