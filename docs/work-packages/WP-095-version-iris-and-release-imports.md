# WP-095: Version IRIs for releases; building on an ontology means building on one release

Status: done

Tier: strong   ·   Depends on: WP-013, WP-015, WP-016   ·   Size: M (one commit series)

## Goal
Every release of a platform project has a version IRI, foreign releases keep the file's `owl:versionIRI`, and an ontology that builds
on another one names the release it builds on (ADR-0025 B2, B3).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B2, B3 and their open details); `docs/domain-model.md` § Identifiers and the
`Project`, `Release` rows; `backend/core/services/identifiers.py` (`UriBuilder`); `backend/core/services/releases.py`;
`backend/core/services/importers/ontology.py` (`prepare`, `after_create`); `backend/core/services/importers/owl.py` (version reading).

## Tasks
1. Domain model: `Release.version_iri` (foreign only); `Project.imports` → M2M to `Release`, at most one release per imported project.
2. Migration: new field; existing `imports` rows are not migrated (dev databases are reset, B3 detail).
3. `UriBuilder.version_uri(release)`: computed for platform projects (`…/<slug>/version/<version>`, B2 detail), stored value for foreign
   ones, `None` otherwise.
4. OWL and SKOS importers read `owl:versionIRI`; the base release stores it.
5. `owl:imports` resolution: version IRI → that release; project URI → the latest release of the matching readable project.
6. API: releases and project detail show the version IRI (technical details only, ADR-0023); `imports` lists project + version.
7. `docs/domain-model.md`, `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A release of a platform project answers its computed version IRI; a frozen import of a file with `owl:versionIRI` keeps it.
- An ontology importing `<…/kur/version/0.1>` is linked to that release, one importing the project URI to the latest release.
- Existing `imports` rows are dropped by the migration (B3 detail: dev databases are reset).

## Tests required
`UriBuilder` (platform, foreign, none); importer reads the version IRI; `imports` resolution (version IRI, project URI, unreadable
project not resolved); API shows the version IRI.

## Out of scope
Exports with `rdfs:isDefinedBy` (WP-096 writes the reference, the RDF export is WP-047); upgrading to a newer release (WP-099); the
resolver serving version IRIs (WP-038).

## Human steps
None (B2 and B3 details decided).
