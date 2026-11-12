# WP-096: A conserFAIRy URI is defined by one project only

Status: done

Tier: strong+review   ·   Depends on: WP-072, WP-095   ·   Size: M (one commit series)

## Goal
No import can define a URI of the conserFAIRy namespace a second time; reused ontology elements under it are references to one
release of the defining project; links to conserFAIRy URIs resolve to the defining project (ADR-0025 B1, B3).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B1, B3, B7); `docs/adr/0020-*.md` (reused elements);
`backend/core/services/importers/base.py` (`run`, `_overlaps`); `backend/core/services/links.py` (`resolve_uri`);
`backend/core/services/identifiers.py` (`UriBuilder`, `is_absolute_uri`); `backend/core/schemas/projects.py` (`_not_platform_uri`).

## Tasks
1. `UriBuilder.parse(uri)` → (slug, local id) for URIs under `BASE_URI` (organisation segments follow in WP-102), else `None`.
2. Importers, frozen and continued: refuse kept URIs under `BASE_URI` (scheme, ontology, elements) with one plain message that points
   to "publish a new version of the original project" (no project named: no existence leak).
3. Reused ontology import: each kept element under `BASE_URI` must be contained in a release of a readable project that defines it;
   that release is added to `imports` (at most one per project, WP-095); anything else is refused without naming projects (B1 detail).
4. `LinkBuilder.resolve_uri`: a conserFAIRy URI resolves to the defining project (readable by the writer), never to a reusing one;
   foreign URIs keep the WP-072 order.
5. `UriOverlapService` (WP-072) stays for foreign URIs; platform URIs no longer reach it on import (they are refused or references).
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- Importing a released conserFAIRy vocabulary's own export as frozen or continued is refused; as reused it creates new URIs.
- Reusing a released conserFAIRy ontology keeps the element URIs, links its release in `imports`, and the elements are read-only.
- A reused import with a conserFAIRy element URI that no readable release defines is refused, with the same message whether a private
  project holds it or nobody does.
- A `{uri}` link to `BASE_URI + slug + "/" + notation` resolves to that project's resource.

## Tests required
Importer refusals per mode and kind; reused ontology from a public, a private (unreadable) and a missing source; `UriBuilder.parse`;
`resolve_uri` for platform URIs (defining project, reusing project, unreadable); API test of the refusal (allowed/denied unchanged).

## Out of scope
Version upgrades (WP-099); organisation segments (WP-102); cleaning existing databases.

## Review focus
Every importer path checks kept URIs (scheme, ontology, elements, deprecations' `replaced_by`); no message or report reveals a private
project; `parse` cannot be tricked by `BASE_URI` look-alikes (case, `..`, encoded slashes, other ports).

## Review
2026-11-12 · Claude Opus 5.5 (batch WP-075/072/074/096; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
No findings. Frozen and continued imports refuse kept platform URIs (scheme/ontology URI, version IRI, elements) with a message that
names no project; reused ontology elements must be in a readable release of the defining project (same message for private and
missing). `platform_path` normalises scheme, host case, trailing dot, default ports, userinfo, percent-encoding (incl. `%2F`) and dot
segments, and errs towards "inside"; `parse` rejects queries, fragments and other shapes. `_defining` resolves only into readable
projects without own namespace or kept URI. `replaced_by` values are references, not definitions, so they are not refused.
- Open question added: Q82 (links from other projects to unreleased concepts of a conserFAIRy vocabulary).

Verdict: **pass**.

## Human steps
None (B1 detail decided).
