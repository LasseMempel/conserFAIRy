"""Route sweep (WP-084, audit 2026-11 § 02 "Permissions on every router"): every operation of the live OpenAPI schema with a
`{slug}` hides private projects from strangers, refuses anonymous and viewer writes and lets anyone read public projects. A new
operation is covered without editing this file; an operation that differs on purpose goes into an allow-list with its reason."""

import re
from urllib.parse import urlencode

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from core.api import api
from core.testing import ORCID, client_for

SAFE = {"get", "head", "options"}
# Placeholders for the other path parameters: the permission check runs before the item is looked up.
PARAMS = {
    "record_id": "K7P2QX",
    "version": "1.0",
    "project": "missing-project",
    "orcid": ORCID["target"],
    "segment": "missing-organisation",
}
# Strings are absolute URIs unless their name asks for something else.
STRINGS = {"slug": "sweep-project", "project": "missing-project", "orcid": ORCID["target"], "version": "1.0"}
# These check the project kind before the role (the answer reveals nothing the caller cannot read): the sweep runs them on a
# project of that kind, so the role check is what answers.
KIND_FIRST = {"PUT update_ontology_header": "ontology"}
# Writes that need only read access: they create a new project of the caller and leave this one unchanged. Anonymous callers
# and strangers to a private project are still refused.
READ_ACCESS_WRITES = {"POST derive_profile": "derives an own copy of a visible profile release (ADR-0019)"}


class Sample:
    """The smallest request the schema accepts (required fields only), so that validation (422) does not answer before the
    permission check does."""

    def __init__(self, schema: dict):
        self.schemas = schema["components"]["schemas"]

    def value(self, node: dict, name: str = ""):
        if "$ref" in node:
            return self.value(self.schemas[node["$ref"].rsplit("/", 1)[1]], name)
        if "anyOf" in node:
            return self.value(next(o for o in node["anyOf"] if o.get("type") != "null"), name)
        if "enum" in node:
            return node["enum"][0]
        kind = node.get("type")
        if kind == "object" and isinstance(node.get("additionalProperties"), dict) and not node.get("properties"):
            return {"en": self.value(node["additionalProperties"], name)}  # language maps
        if kind == "object":
            return {key: self.value(node["properties"][key], key) for key in node.get("required", [])}
        if kind == "array":
            return [self.value(node["items"], name) for _ in range(node.get("minItems", 0))]
        if kind in ("integer", "number"):
            return node.get("minimum", 1)
        if kind == "boolean":
            return False
        if node.get("format") == "binary":
            return SimpleUploadedFile(f"{name}.ttl", b"")
        if node.get("format") == "date-time":
            return "2026-01-01T00:00:00Z"
        return STRINGS.get(name, "https://example.org/sweep")

    def request(self, client, method: str, path: str, operation: dict, slug: str):
        target = re.sub(r"\{(\w+)\}", lambda m: slug if m.group(1) == "slug" else PARAMS[m.group(1)], path)
        query = {
            p["name"]: self.value(p["schema"], p["name"])
            for p in operation.get("parameters", [])
            if p["in"] == "query" and p.get("required")
        }
        target += f"?{urlencode(query)}" if query else ""
        content = operation.get("requestBody", {}).get("content", {})
        if "multipart/form-data" in content:
            return client.post(target, data=self.value(content["multipart/form-data"]["schema"]))
        if "application/json" in content:
            body = self.value(content["application/json"]["schema"])
            return getattr(client, method)(target, data=body, content_type="application/json")
        return getattr(client, method)(target)


SCHEMA = api.get_openapi_schema()
SAMPLE = Sample(SCHEMA)


def operations(slug_only: bool = True, safe: bool | None = None) -> list[tuple[str, str]]:
    return sorted(
        (method, path)
        for path, methods in SCHEMA["paths"].items()
        if slug_only == ("{slug}" in path)
        for method in methods
        if safe is None or safe == (method in SAFE)
    )


def ids(op) -> str:
    return f"{op[0].upper()} {SCHEMA['paths'][op[1]][op[0]]['operationId']}"


def status(actor: str, users, op, slug: str) -> tuple[int, bytes]:
    """Status code and the start of the body (shown when an assertion fails)."""
    method, path = op
    response = SAMPLE.request(client_for(actor, users), method, path, SCHEMA["paths"][path][method], slug)
    return response.status_code, response.content[:200]


@pytest.mark.django_db
@pytest.mark.parametrize("op", operations(), ids=ids)
@pytest.mark.parametrize("actor", ["anonymous", "other"])
def test_private_project_is_hidden_from_strangers(world, op, actor):
    users, projects = world
    expected = 401 if actor == "anonymous" and op[0] not in SAFE else 404
    code, body = status(actor, users, op, projects["private"].slug)
    assert code == expected, body


@pytest.mark.django_db
@pytest.mark.parametrize("op", operations(safe=False), ids=ids)
@pytest.mark.parametrize("visibility", ["private", "public"])
def test_viewer_and_stranger_cannot_write(world, op, visibility):
    users, projects = world
    project = projects[visibility]
    if ids(op) in KIND_FIRST:
        project.kind = KIND_FIRST[ids(op)]
        project.save(update_fields=["kind"])
    refused = (
        {} if ids(op) in READ_ACCESS_WRITES else {"viewer": 403} | ({"other": 403} if visibility == "public" else {})
    )
    actors = refused | ({"anonymous": 401} if visibility == "public" else {})
    for actor, wanted in actors.items():
        code, body = status(actor, users, op, project.slug)
        assert code == wanted, (actor, body)


@pytest.mark.django_db
@pytest.mark.parametrize("op", operations(safe=True), ids=ids)
def test_public_project_is_readable_by_anyone(world, op):
    users, projects = world
    code, body = status("anonymous", users, op, projects["public"].slug)
    assert code not in (401, 403), body


@pytest.mark.django_db
@pytest.mark.parametrize("op", operations(slug_only=False, safe=False), ids=ids)
def test_writes_without_slug_need_a_login(world, op):
    users, _ = world
    code, body = status("anonymous", users, op, "")
    assert code == 401, body


def query_slug_operations() -> list[tuple[str, str]]:
    """Reads without `{slug}` in the path that take the project as a `slug` query parameter (WP-139 search)."""
    return [
        (method, path)
        for method, path in operations(slug_only=False, safe=True)
        if any(p["name"] == "slug" and p["in"] == "query" for p in SCHEMA["paths"][path][method].get("parameters", []))
    ]


def test_query_slug_operations_are_known():
    assert [ids(op) for op in query_slug_operations()] == ["GET search_records"]


@pytest.mark.django_db
@pytest.mark.parametrize("op", query_slug_operations(), ids=ids)
@pytest.mark.parametrize("actor", ["anonymous", "other"])
def test_a_private_slug_in_the_query_shows_nothing(world, op, actor):
    """The minimal request with `slug` of a private project: answered, but nothing of that project in it."""
    users, projects = world
    method, path = op
    operation = SCHEMA["paths"][path][method]
    query = {p["name"]: SAMPLE.value(p["schema"], p["name"]) for p in operation["parameters"] if p.get("required")}
    query["q"] = "sweep"
    response = getattr(client_for(actor, users), method)(
        path.replace("/api", "/api", 1), {**query, "slug": projects["private"].slug}
    )
    assert response.status_code == 200, response.content[:200]
    assert projects["private"].slug not in response.content.decode()
