# ADR-0002: URI and PID policy

Status: accepted (2026-11-04, revised 2026-11-05)

## Decision
- Base namespace: `https://www.w3id.org/conserFAIRy/` (`BASE_URI`, one env setting). Project namespace = `BASE_URI + slug + "/"`;
  resource URI = namespace + `local_id`. w3id path matching is case-sensitive; decide the exact casing at registration
  (lowercase `conserfairy` is recommended) and set `BASE_URI` accordingly before the first public export.
- The database stores slug and local id, never full URIs, except for uploaded vocabularies (below).
- Two project origins:
  - `native`: developed in the app, editable, URIs minted in the platform namespace, resolved by the app.
  - `uploaded`: read-only vocabulary from an RDF dump that the user uploaded. Resources keep their full original URI
    (`local_id` = URI); the app does not resolve these URIs. The owner can delete it while no binding references it (ADR-0008).
- Remote vocabularies (DANTE, Getty, Wikidata, ...) are never mirrored or cached long-term. They are queried through adapters (ADR-0008). The only copy is an explicit derivation into a new native project (below).
- **Deriving a foreign vocabulary** (checkbox "reuse and extend an existing foreign vocabulary" at project creation, RDF import into a native
  project, Frankenvok copy of selected concepts; source: upload or remote adapter such as DANTE): every concept is
  treated like a newly created one. The notation is never taken over; the server proposes a fresh one. The link to the original is
  `skos:exactMatch` (full original URI). Nothing else identifies the origin per concept; provenance and rights are per project (ADR-0009).
- **Single creation** (form): the proposed notation may be overwritten in the form; once the concept exists its URI is fixed.
- **Bulk creation** (import): the server assigns all notations in one batch (unique within project and batch). The preview shows
  original URI → new notation and offers the mapping as a download. There is no per-row editing; users who want their own
  notations supply a CSV with a `notation` column (ADR-0007). After the import is committed, notations are immutable.
- **Table import (CSV, own tables) keeps given notations**, also for round trips of exported CSVs. The import creates the vocabulary in state
  `staging`: notations stay editable (including a "re-mint all" action) until the first save/commit, then they are frozen.
  MVP: only valid files are imported (duplicates and invalid values fail with a list of errors). After the first commit nothing invalid can be saved (ADR-0012).
  Later (WP-047): invalid rows also land in the table view, which is the default view of a vocabulary (sunburst and indented tree are
  alternative views); errors such as "notation already used" or "hierarchy cycle" are shown at the affected cells and block the first commit.
  Technically `Resource.local_id` is null while staging (unique per project ignores nulls); the staged notation sits in the data.
- `local_id` of concepts is the `skos:notation`: 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, server-generated, unique per
  project. Concepts are only deprecated, never deleted after publication.
- Slugs are globally unique, lowercase, immutable once the project has a release; a reserved list (`api`, `comments`, `admin`,
  `terms`, ...) cannot be used.
- Comments/annotations get resolvable IRIs (`{namespace}comments/{uuid}`). They are resolvable while they exist
  (HTTP 410 afterwards), not persistence-guaranteed PIDs, and are not part of standard exports.
- Private documentation projects use internal UUIDs; URIs become dereferenceable on publication/export.
- A resolver in the app serves HTML, Turtle and JSON-LD by content negotiation for native projects. The w3id entry needs one redirect rule to it.
  The PID (concept, class, property, comment) is not the UI URL: the resolver answers `text/html` with a 303 redirect to the UI route (for example
  `/p/:slug/c/:notation`, a route with URL parameters in React Router; comments redirect to their concept's page with an anchor) and serves RDF for the RDF types.
  nginx must fall back to `index.html` for UI routes so deep links work.

## Why
w3id is a cheap, redirectable PID that fits the consortium. Data later published under another PID is linked with `dct:isReplacedBy`
or `owl:sameAs`. Pre-existing namespaces of other services (for example the LEIZA thesaurus in DANTE) stay with their owners; the
app reads them via adapters or as uploaded dumps.

## Consequences / risks
- Changing `BASE_URI` only affects URIs generated afterwards; already exported data keeps old URIs, so old redirects must stay.
- Namespace continuity must not depend on one person: register w3id with several maintainers (institutional contact), document the
  redirect, and offer a full data export. Do not automate w3id repository changes.
- Fast growth of derived vocabularies is expected; mapping support (SSSOM export, match suggestions) is part of the roadmap (WP-045).
