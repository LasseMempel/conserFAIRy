"""Coded validator errors (ADR-0027)."""

from pydantic_core import PydanticCustomError


class CodedValueError(PydanticCustomError):
    """A validator error with a code and params. Pydantic reports it with `type` = code and `ctx` = params, `msg` = the English
    message (`{name}` placeholders are filled from params), so the code reaches the UI through service items and ninja's
    request validation alike."""

    def __new__(cls, code: str, message: str, params: dict | None = None):
        return super().__new__(cls, code, message, params or {})
