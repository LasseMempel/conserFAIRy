# Audit 2026-11 · Task 2: security, end to end

Against `docs/review-checklist.md` and ADR-0018. Evidence: tests in `backend/core/tests_audit.py`, command output quoted below, or
exact code lines. Paths are relative to `backend/` unless stated.

## Result in one paragraph
The permission model holds on every router, CSRF is enforced, user text is never rendered as HTML or as a non-http link, parsers do
not reach the network, and the app makes no outbound request. The real problems are at the edges: links between projects of
different owners (one high finding), work that any visitor or any ORCID account can make the server do (three medium findings),
and a configuration that fails open when `ENVIRONMENT` is forgotten.

## High

### S-1 (= AUDIT-8) · A stranger's link makes a project undeletable and leaks ids of a private project
`core/services/links.py:20-25`, `core/models/resources.py:53`, `core/services/projects.py:95`, `core/services/resources.py:146`.
Details, scenario and fix in `01-cross-cutting-correctness.md`. Security view: (a) denial of a legitimate action by any logged-in
user (`DELETE /api/projects/{slug}` → HTTP 500 `RestrictedError`), (b) the 409 of a blocked resource delete names local ids of a
project the caller cannot see. Tests: `test_project_delete_survives_links_from_other_projects`,
`test_resource_delete_does_not_name_resources_of_hidden_projects`. WP-072 (draft, `strong+review`) covers the link resolution; extend it
by the delete path.

## Medium

### S-2 · Import work is unbounded for any ORCID account
- **Where:** `djangoproject/settings.py:212` (50 MB), `core/services/importers/rdf.py` (whole file in memory, parsed in the request),
  `Dockerfile:29` (3 sync Gunicorn workers, default 30 s timeout).
- **Evidence (measured on this machine):** rdflib parses a 3.5 MB Turtle file in 1.9 s and 17.5 MB in 10.2 s (linear: ~30 s for 50 MB,
  before mapping); mapping and storing 100 000 concepts adds 20 s. The import dialog runs everything twice (dry run, then import).
  A file near the limit therefore always ends in a worker timeout (502, no message for the user), and three parallel uploads occupy
  every worker. Anyone with an ORCID iD can log in.
- **Expected:** the size limit matches what a request can process, or large imports do not run in the request.
- **Fix:** lower `UPLOAD_MAX_BYTES` to what fits the timeout (≈ 10 MB) and set an explicit `--timeout`; later a background job with
  progress. Add a per-user import throttle (django-ninja `throttle=`).

### S-3 · Anonymous visitors can trigger a full SHACL validation of a public documentation project
- **Where:** `core/api/exports.py:62` (`GET /api/projects/{slug}/shacl`, `auth=None`), also `/export` and per-record variants.
- **Evidence:** on the demo data (2 records) `curl` as anonymous: `200 0.40s` for `/shacl`, `0.11s` for `/export`. The work is linear in
  records (pyshacl over the whole graph), nothing is cached and nothing is throttled; a project with 1 000 records costs minutes per
  request.
- **Fix:** require login for the project-wide report, cache it per `Project.revision` (the ETag pattern already used for the tree),
  and throttle anonymous exports.

### S-4 · The configuration fails open
- **Where:** `djangoproject/settings.py:21-22,43-46,198-209`; `.env.example:15-18` (root).
- **Scenario:** a server is started as the README says (`cp .env.example .env && docker compose up`) and reached from outside.
  `ENVIRONMENT=development` is the default in code and in the example file, so the secret key `change-me` is accepted, cookies are
  not `Secure`, and there is no HSTS or SSL redirect. Nothing warns.
- **Expected:** an instance that is not in `DEBUG` and not explicitly a local stack refuses to start with a placeholder key.
- **Fix:** apply the `SECRET_KEY` check whenever `DEBUG` is false (a local stack then needs one generated key in `.env`; `make setup`
  can write it), and add a `manage.py check --deploy` step to the stack's entrypoint that logs loudly outside production.
  This does not weaken the production block; it widens it.

### S-5 (= AUDIT-7) · Editors can write arbitrary resource types into documentation projects through the API
See `01-cross-cutting-correctness.md`. Not a privilege escalation (the editor may write records anyway), but it bypasses record
validation and blocks every later pin. Test: `test_resources_api_refuses_documentation_projects`.

## Low

| ID | Finding | Where | Evidence / fix |
|---|---|---|---|
| S-6 | No `Content-Security-Policy` anywhere (nginx or Django); ADR-0018 relies on React escaping and ESLint alone | `frontend/nginx.conf:21-23` | add `default-src 'self'; frame-ancestors 'none'; object-src 'none'` (check the theme fonts/logos first) |
| S-7 | `limit` of paginated lists has no maximum (`NINJA_PAGINATION_MAX_LIMIT` = ∞) | `core/api/resources.py:53`, `core/api/records.py` | `curl …/resources?limit=100000` → 200, 886 kB for 1 024 concepts; set the setting to 500 |
| S-8 | Parser edge cases answer HTTP 500 instead of 422 (no stack trace leaves the server: `DEBUG` false) | AUDIT-9, AUDIT-10 | tests in `tests_audit.py` |
| S-9 | Deriving a public profile whose ontology is private returns that ontology's slug and version | `core/services/profiles.py:84` (no visibility check) | experiment: `other` → `GET /api/projects/onto` 404, `POST …/profile/derive` 201, derived profile shows `{"project": "onto", "version": "1.0"}`. Either refuse or accept and document |
| S-10 | Members of a documentation project see title, slug and the full form of a pinned profile they may not open | `core/api/projects.py:56`, `core/api/records.py` (`record_schema`) | needed to fill the form, so probably intended: state it in ADR-0019 |
| S-11 | Django admin with password login is proxied publicly (`/admin/`), no rate limit; `HEADLESS_SERVE_SPECIFICATION = True` also in production | `frontend/nginx.conf:25`, `djangoproject/settings.py:248` | restrict `/admin/` by network or drop it from the proxy; serve the spec only in `DEBUG` |
| S-12 | Labels accept bidirectional override and zero-width characters (`A‮​evil` imports fine) | `core/schemas/fields.py` (`clean_text`) | spoofing of term labels in a shared vocabulary; strip or reject Unicode category `Cf` except ZWJ/ZWNJ |

## Checked and found in order
- **Permissions on every router:** a sweep over all 37 operations that carry `{slug}` (generated from the OpenAPI schema), for a
  private vocabulary and a private documentation project: every `GET` answers 404 to anonymous and to a logged-in stranger;
  every unsafe method answers 401 to anonymous and 403 (or 404/422 before the body is valid) to a viewer. Public projects: logged-in
  non-members are contributors and cannot write (`can_edit` needs editor). Site admins act as owners. Sources: internal sources are
  visible exactly when their project is (`SourcePermissions`). The sweep is worth keeping as a permanent test (task 4, proposal P-3).
- **CSRF:** unsafe requests without a token are refused (`core/tests_projects.py:202`, `core/tests_imports.py:287`); all writes use
  `SessionAuth`; cookies are `SameSite=Lax`.
- **Uploads and parsers:** size is checked before the file is read; Turtle never dereferences; JSON-LD with remote contexts is refused
  before parsing, also when the context hides in a term definition or inside `@graph` (new regression test); RDF/XML external
  entities and entity bombs are covered by existing tests with the network blocked.
- **Rendering of user text:** no `dangerouslySetInnerHTML` outside shadcn; every link built from data goes through
  `safeHttpUrl` (`frontend/src/lib/urls.ts`, `components/values/external-link.tsx`); project and element URIs must be http(s) on
  input; `javascript:` IRIs in imports are rejected. Download file names are built from validated slugs, UUIDs and versions.
- **Raw SQL:** only the recursive CTEs in `GraphService` and the parameterized `unnest` query in `RecordService.identifiers`.
- **Production block of `settings.py`:** unchanged and complete for `ENVIRONMENT=production` (secure cookies, HSTS with preload,
  SSL redirect, proxy header, nosniff, referrer policy); `BASE_URI` and a real `SECRET_KEY` are required there.
- **e2e commands:** `e2e_session` and `e2e_database` refuse in production and outside `DEBUG`/`E2E=1`; the database command only
  ever drops a database whose name ends in `_e2e`.
- **Outbound requests:** none. No HTTP client library is imported in `backend/` (only `scripts/healthcheck.py` calls localhost);
  the frontend has no `fetch(` outside the generated clients; pyshacl runs with `inference="none"` and the test suite blocks sockets.
