"""The public resolver at `id/` (WP-038): a plain Django view, not ninja, as it answers redirects, not JSON. 303 See Other to the
target of `Resolver` with `Vary: Accept`; everything else the same plain-text 404 (private projects look like unknown ones).
GET and HEAD only; anonymous clients share the bucket of the anonymous exports."""

from urllib.parse import quote

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.utils.cache import patch_vary_headers
from django.views.decorators.http import require_safe

from core.api.throttles import ANONYMOUS_EXPORTS
from core.services.resolver import Resolver


def _text(status: int, body: str) -> HttpResponse:
    return HttpResponse(body, status=status, content_type="text/plain; charset=utf-8")


@require_safe
def resolve(request: HttpRequest, rest: str) -> HttpResponse:
    if not ANONYMOUS_EXPORTS.allow_request(request):  # signed-in users have no key: always allowed
        response = _text(429, "Too many requests.\n")
        if (wait := ANONYMOUS_EXPORTS.wait()) is not None:
            response["Retry-After"] = str(int(wait) + 1)
        return response
    target = None
    if not request.META.get("QUERY_STRING"):  # URIs carry no query (`UriBuilder.split`)
        uri = settings.BASE_URI + quote(rest, safe="/")  # Django decoded the path; split decodes once more
        target = Resolver(request.user).target(uri, request.headers.get("Accept"))
    if target is None:
        return _text(404, "Not found.\n")
    response = HttpResponse(status=303)
    response["Location"] = target
    patch_vary_headers(response, ["Accept"])
    return response
