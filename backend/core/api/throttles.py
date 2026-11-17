"""Request throttles (WP-080, audit S-2, S-3), counted in the shared Django cache (database cache, D4). A throttled request
answers 429 in the service-error shape (`throttle.too_many`, core/api/__init__.py). Clients are identified by ninja's `get_ident`:
with `NINJA_NUM_PROXIES` it takes the address our outermost proxy saw, never an entry a client forged into `X-Forwarded-For` (D5)."""

from django.http import HttpRequest
from django.utils.crypto import salted_hmac
from ninja.throttling import SimpleRateThrottle


class ImportThrottle(SimpleRateThrottle):
    """Per signed-in user (every import needs a session); dry runs and editions count as imports (D2)."""

    scope = "imports"

    def get_cache_key(self, request: HttpRequest) -> str:
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class AnonymousThrottle(SimpleRateThrottle):
    """Per client address for visitors without a session (D3); signed-in users are not throttled here. The key holds a keyed hash
    of the address, never the address: the database cache deletes expired rows only once it is full, so a plain address could stay
    in the table long after its minute (WP-108 data minimisation; the privacy notice says so)."""

    def __init__(self, rate: str, scope: str):
        self.scope = scope
        super().__init__(rate)

    def get_cache_key(self, request: HttpRequest) -> str | None:
        if request.user.is_authenticated:
            return None
        return self.cache_format % {
            "scope": self.scope,
            "ident": salted_hmac(self.scope, str(self.get_ident(request))).hexdigest(),
        }


# One instance per group: the endpoints of a group share the bucket.
IMPORTS = ImportThrottle("30/hour")
ANONYMOUS_EXPORTS = AnonymousThrottle("30/min", "anonymous_exports")
ANONYMOUS_SEARCH = AnonymousThrottle("30/min", "anonymous_search")  # record search across projects (WP-141 D5, Q126)
