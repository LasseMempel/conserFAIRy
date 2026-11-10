"""Domain errors raised by services; the API maps them to HTTP status codes."""


class ServiceError(Exception):
    status = 400

    def __init__(self, message: str, errors: list[str] | None = None, field: str | None = None, extra: dict | None = None):
        """`field`: the request field the error belongs to, so a form can show it at that input (Q39).
        `extra`: further keys of the error body (e.g. `current` for a stale record write, WP-024)."""
        super().__init__(message)
        self.message = message
        self.errors = errors or []
        self.field = field
        self.extra = extra or {}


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
