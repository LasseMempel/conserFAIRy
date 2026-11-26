# WP-038: Public resolver for conserFAIRy URIs

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-012, WP-036, WP-047, WP-179, WP-212 (RDF of one entry)   ·   Size: M (one commit series)
<!-- +review: new public route outside /api/, `frontend/nginx.conf` location, settings (redirect host). -->

## Goal
Every URI in the conserFAIRy namespace dereferences: `BASE_URI/<slug>/<local id>` (term, class, property, record),
`BASE_URI/<slug>/` (project) and `BASE_URI/<slug>/version/<v>` (release, ADR-0025 B2) answer by content negotiation: `text/html`
→ 303 to the app page, Turtle and JSON-LD → 303 to the RDF of WP-212/WP-047 (or served directly, D1). Private projects and unknown URIs
answer 404 alike; deprecated resources still resolve and say so (`owl:deprecated`, `dct:isReplacedBy`); deleted ones answer 404 (D3).
w3id `conserfairy/*` redirects to `<app>/id/*` (Q3; human step).

## Read first
`docs/adr/0002-uri-policy.md` § Decision (resolver paragraph); `docs/adr/0025-platform-uris-versions-and-upgrades.md` § B2, Details;
`docs/adr/0026-organisations-and-institutional-namespaces.md` § Consequences (organisation segment);
`backend/core/services/identifiers.py` (`UriBuilder.platform_path`, `parse`); `backend/djangoproject/urls.py`;
`frontend/nginx.conf.template` (backend locations); `docs/work-packages/WP-047-rdf-downloads-for-every-kind.md` § Tasks 1; `docs/work-packages/WP-212-rdf-of-one-entry.md` § Tasks 1;
`frontend/src/App.tsx` (routes, `?item=`).

## Seams
- `UriBuilder.parse` is the only URI reader (also used by `LinkBuilder`); organisation segments (WP-102) parse there too, so the
  resolver gets them for free; `tests_identifiers*.py`.
- Visibility: `ProjectService.get` for the reader (anonymous on the public resolver): private → 404, never 403 (STATUS rule:
  refusals name no project).
- State served (D2): what a URI means for other projects is its latest release (ADR-0025 B4, `LinkBuilder.resolve_uri`); the
  resolver follows the same rule.
- nginx: new location `${URL_PREFIX}/id/` to the backend (CSP and headers as the API); the SPA fallback must not swallow it.
- Throttle: anonymous resolver hits share `ANONYMOUS_EXPORTS` (bot policy WP-167 later).
- Dev: `BASE_URI` default `http://127.0.0.1:8000/id/` already points at the backend.

## Tasks
1. `core/services/resolver.py` (`Resolver`): URI path → (project, kind, local id | version | none, format suffix, D1) via `UriBuilder`;
   visibility; the
   target (app path or RDF URL) per accepted type; `Accept` parsing with quality values (`text/turtle`, `application/ld+json`,
   `application/rdf+xml` for ontologies, `text/html` default).
2. Django view at `id/<path:rest>` (outside ninja: it answers redirects, not JSON), 303 with `Vary: Accept`; 404 page plain text.
3. App paths: term/class/property → `/p/<slug>/<concepts|classes|properties>?item=<id>`; record → `/p/<slug>/records/<id>`;
   project → `/p/<slug>`; version → `/p/<slug>/releases` (D4).
4. `frontend/nginx.conf.template`: `location ~ ^${URL_PREFIX}/id/` → backend; `docs/install.md` (w3id rule text for the human).
5. `docs/STATUS.md` (new line: resolver), `CHANGELOG.md`; Q3/Q41 notes: Q41's resolver part answered.

## Acceptance criteria
- `curl -H 'Accept: text/turtle' <BASE_URI>/conservation-thesaurus/<notation>` → 303 to that term's RDF; with `text/html` → 303
  to the term in the app; `…/<notation>.ttl` → 303 to the Turtle whatever `Accept` says.
- A private project's resource URI → 404 for anonymous, the same body as an unknown URI.
- A version IRI resolves to the release's RDF (Turtle) and to the releases page (HTML).

## Tests required
Resolver service: every URI shape (resource, project, version, organisation segment once WP-102 is in, unknown, look-alike host,
query/fragment refused); `Accept` negotiation incl. q-values and `*/*`; format suffixes (and an id that ends like one); visibility (public, private as member and as stranger,
deprecated, deleted); view: 303 + `Vary`, 404; nginx config test if one exists for locations (`core/tests_limits.py` pattern).

## Out of scope
PID guarantees and entity records for legacy IDs (WP-048). Serving HTML pages from the backend. The w3id pull request (human).

## Review focus
No open redirect: targets are built only from parsed slug, id and version (validated patterns), never from the request's path text;
private projects indistinguishable from unknown ones (status, body, timing within reason); `Accept` parsing cannot raise.

## Decisions
- D1 **Decided (human 2026-11-25): forward (303 See Other), never serve.** A URI without a suffix negotiates by `Accept` (`text/html` → app
  page, RDF types → the RDF of WP-212/WP-047). A URI with a format suffix (`…/ab12cd.ttl`, `.jsonld`, `.rdf` for ontologies) forwards
  straight to that format, whatever `Accept` says, so a browser can open the file. The suffix is split off only when the rest is a
  known entry (an entry whose own id ends like a suffix wins). The w3id rule stays one generic `conserfairy/* → <app>/id/*`: the
  resolver does negotiation and suffixes itself.
- D2 **Decided (human 2026-11-25, Q153): RDF from the latest release** (unreleased → 404); HTML always to the app page (which shows the current
  state to everyone who may read the project).
- D3 **Decided (human 2026-11-25): deleted and unreleased resources answer 404** like unknown ones (they were never visible as published); no
  tombstones.
- D4 **Decided (human 2026-11-25): a version IRI's HTML target is the releases page.**
- D5 **Decided (human 2026-11-25): only the conserFAIRy namespace is resolved** (personal and organisation projects under `BASE_URI`). A project
  with its own namespace (allowed until its first release, organisation projects too) is resolved by whoever owns that domain;
  no route for full foreign URIs.

## Human steps
After deployment (host decided with IT): the w3id pull request for `conserfairy/*` → `<app>/id/*` (ADR-0002: do not automate
w3id changes). Not needed in dev.

## Result
- `core/services/resolver.py` (`Resolver`, `Accept`) and the view `core/api/resolver.py` at `id/<path:rest>`; nginx forwards
  `/id/` with the backend paths (same server-level headers). `UriBuilder.split` reads every shape (project, resource, version;
  organisation segment) and `parse` now sits on it; `project_rdf` downloads carry `FORMATS` as class attributes.
- Targets are absolute URLs under `FRONTEND_BASE_URL` (it carries the prefix and, in dev, points at the Vite server), so no new
  setting. Existence = the latest release holds the entry (D2/D3); this also applies to the HTML answer and to the project URI
  (a project without a release answers 404 to everyone, members included).
- Not resolved (404): the organisation URI `BASE_URI/<segment>/` (no package names it; the app has `/o/<segment>`), comment IRIs
  (ADR-0002; no resolvable comments yet), RDF/XML of single entries (the entry routes have Turtle and JSON-LD only).
- Tests: `core/tests_resolver.py` (51).

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- No open redirect: `Resolver._url` joins `FRONTEND_BASE_URL` with quoted slug, version and local id of rows found in the
  database (`urlencode` for `?item=`/`?id=`), never request text. Private, unknown, unreleased and own-namespace URIs all give
  `None` → the same plain-text 404. `Accept` parsing: at most 50 ranges, `float` guarded, NaN/out-of-range → 0; cannot raise.
- View: `require_safe`, a query string → 404, throttle shared with anonymous exports, `Vary: Accept`. nginx: `id` added to the
  backend location only (headers unchanged).
- Seams looked at: `UriBuilder.parse` now on `split` (readers `LinkBuilder`, `tests_identifiers*`, `resolver.py`);
  `ReleaseService.latest_local_ids` (resolver, links).
- The Result's "Not resolved" points: row Q176 item 4.
- Verdict: **pass**.
