"""Domain errors raised by services; the API maps them to HTTP status codes. Codes and params: ADR-0027."""

from dataclasses import dataclass, field

from pydantic import ValidationError

# Body keys of a service error; `extra` must not use them.
BODY_KEYS = frozenset({"detail", "errors", "field", "code", "params", "items"})
# Common pydantic error types → our codes (ADR-0027 § 4); our own codes contain a dot, pydantic's never do.
PYDANTIC_CODES = {
    "missing": "validation.missing",
    "string_too_long": "validation.string_too_long",
    "string_pattern_mismatch": "validation.string_pattern_mismatch",
    "extra_forbidden": "validation.extra_forbidden",
}
_SCALARS = (str, int, float, bool, type(None))


def _json_safe(value) -> bool:
    if isinstance(value, _SCALARS):
        return True
    if isinstance(value, list | tuple):
        return all(_json_safe(v) for v in value)
    return isinstance(value, dict) and all(isinstance(k, str) and _json_safe(v) for k, v in value.items())


@dataclass(frozen=True)
class ErrorItem:
    """One listed error: the English `text` (body `errors`, technical details) and, if the UI can say it, `code` + `params`."""

    text: str
    code: str | None = None
    params: dict = field(default_factory=dict)

    def about(self, prefix: str, subject, sep: str = ": ") -> "ErrorItem":
        """The same error, belonging to a named thing: text `prefix: text`, params `subject` (ADR-0027 § 2)."""
        return ErrorItem(f"{prefix}{sep}{self.text}", self.code, {"subject": subject, **self.params})

    def as_dict(self) -> dict:
        return {"code": self.code, "params": self.params, "text": self.text}

    @classmethod
    def from_validation(cls, exc: ValidationError, root: str = "data") -> list["ErrorItem"]:
        """Pydantic errors as items: `CodedValueError` keeps its code and params, common types get `validation.*` codes.
        `root`: the location of errors about the whole value."""
        items = []
        for error in exc.errors(include_url=False):
            location = ".".join(str(part) for part in error["loc"]) or root
            kind = error["type"]
            code = kind if "." in kind else PYDANTIC_CODES.get(kind)
            context = error.get("ctx", {}) if code else {}
            params = {"field": location, **{k: v for k, v in context.items() if _json_safe(v)}}
            items.append(cls(f"{location}: {error['msg']}", code, params if code else {}))
        return items


class ServiceError(Exception):
    status = 400

    def __init__(
        self,
        message: str,
        errors: list[str | ErrorItem] | None = None,
        field: str | None = None,
        extra: dict | None = None,
        code: str | None = None,
        params: dict | None = None,
    ):
        """`field`: the request field the error belongs to, so a form can show it at that input (Q39).
        `extra`: further keys of the error body (e.g. `current` for a stale record write, WP-024).
        `code`/`params`: what the UI translates (ADR-0027); `errors` may be texts or coded items."""
        super().__init__(message)
        self.extra = extra or {}
        if BODY_KEYS & self.extra.keys():
            raise ValueError(f"extra must not use the body keys {sorted(BODY_KEYS & self.extra.keys())}")
        self.message = message
        self.items = [e if isinstance(e, ErrorItem) else ErrorItem(e) for e in errors or []]
        self.errors = [item.text for item in self.items]
        self.field = field
        self.code = code
        self.params = params or {}

    def body(self) -> dict:
        body = {**self.extra, "detail": self.message}
        if self.errors:
            body.update(errors=self.errors, items=[item.as_dict() for item in self.items])
        if self.field:
            body["field"] = self.field
        if self.code:
            body.update(code=self.code, params=self.params)
        return body


class NotFound(ServiceError):
    status = 404


class Forbidden(ServiceError):
    status = 403


class Conflict(ServiceError):
    status = 409


class Invalid(ServiceError):
    status = 422


class TooLarge(ServiceError):
    status = 413


class TooManyRequests(ServiceError):
    status = 429
