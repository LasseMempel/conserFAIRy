# WP-072: Same URIs in several projects: warn on import, resolve links safely

Status: done

Tier: strong+review   ·   Depends on: WP-014, WP-015, WP-016, WP-027   ·   Size: M (one commit series)

## Goal
Importing or creating a project whose project URI, namespace or kept element URIs are already used by another readable project
shows a warning, never an automatic refusal: holding a URI says nothing about authorship, anyone can type `https://example.org/`.
Links and form bindings that point to such a URI resolve predictably, and a private project can no longer break other projects' links
by holding the same URIs.

## Read first
`docs/domain-model.md` § Identifiers and the `Project`, `Resource`, `ResourceLink`, `VocabularySource` rows; `docs/adr/0020-*.md`
(modes, kept URIs); `docs/open-questions.md` Q51; `backend/core/services/importers/base.py` (`run`, dry run, report);
`backend/core/services/links.py` (`resolve_uri`); `backend/core/services/sources/service.py` (`by_scheme`);
`backend/core/management/seed.py`; `core/permissions.py` (readable projects).

## Found while preparing
- Seed commands are idempotent per slug only. The WP-014/015/016 checks seeded the dev DB under `conservationthesaurus`, `kur`,
  `kur-standard`; `make demo` then loaded the same files under `conservation-thesaurus`, `kur-data-model`, `kur-form`: two copies each.
- `LinkService.resolve_uri` resolves a cross-project URI only when exactly one project in the whole DB holds it, **regardless of
  visibility**. Two copies → the link silently becomes an external URI; a private copy breaks public projects' links (and a single
  private match makes a public resource link to a private one).
- `VocabularySourceService.by_scheme` picks the oldest usable internal source with that scheme URI; with copies the choice is silent.
- `reused` ontologies keep element URIs on purpose (ADR-0020), so overlapping element URIs are expected there.
- Audit 2026-11 (AUDIT-8, `docs/audit/2026-11/01-cross-cutting-correctness.md`): `ResourceLink.target` is `RESTRICT`, so a link from
  another project makes `DELETE /api/projects/{slug}` fail with `RestrictedError` (HTTP 500), and the 409 of a blocked resource
  delete lists local ids of referrers in projects the caller cannot read. Any logged-in user can do this to an unreleased project
  whose element URIs they know.
- Versions of a work are releases of one project (ADR-0004), not separate projects; "import a newer edition into an existing frozen
  project" does not exist yet (out of scope, see below).

## Decisions
**Answered (human, 2026-11-11):** D2–D11 as recommended (D1 decided 2026-11-10). Order of the batch: WP-075, WP-072, WP-074.

- **D1** No automatic refusal; a warning only (human, 2026-11-10).
- **D2** Which projects the check sees. Recommendation: only projects the importing user can read (public + memberships). Checking
  private projects of others would be an existence oracle for their URIs.
- **D3** What is compared. Recommendation: `Project.uri` (kept scheme/ontology URI), the stored namespace, and kept element URIs
  (`local_id` = full URI). Warning lists the readable projects (title, slug, link) and the number of overlapping element URIs.
  For `reused` ontologies element overlap with the source is expected and not warned; project URI/namespace still are.
- **D4** Where the warning appears. Recommendation: in the import report (`warnings`, already shown in the dry-run step before the
  user confirms) and in project create/settings when an own namespace is entered (namespace overlap means minted URIs can collide).
  Plain words on the tier-1 import screen (ADR-0023), URIs only in `TechnicalDetails`.
- **D5** Link resolution order in `resolve_uri`. Recommendation: (1) same project; (2) projects the source project is connected to:
  `imports` (ontologies), the pinned profile's binding sources (documentation), the profile's bound vocabularies; (3) a single match
  among **public** projects. Anything else stays an unresolved `{uri}` link (data unchanged, only `ResourceLink.target` is empty).
  Private projects never become targets of another project unless connected in (2) by someone who can read them.
- **D6** `by_scheme` with several usable sources for one scheme URI. Recommendation: keep "internal first, oldest", but the profile
  editor stores the chosen `source` explicitly on the binding whenever more than one source matches, so the choice is visible and stable.
- **D7** Seeds. Recommendation: a seed command also skips ("exists; nothing to do") when an **ownerless** project (a seed) already has the
  same `Project.uri`; user projects with that URI do not stop a seed (squatting).
- **D8** Existing duplicates (dev DBs). Recommendation: no data migration; a read-only `manage.py report_duplicate_uris` is not needed
  for the MVP. Clean dev DBs by hand or with `make db-reset && make demo`.
- **D9** Deleting what other projects link to (audit AUDIT-8). Recommendation: links from **other** projects never block a delete.
  On project delete and on resource delete their `target` is set to empty and `target_uri` stays (the link becomes an unresolved
  `{uri}` link, data unchanged). Links inside the same project block a resource delete as today. Alternative: block with a
  message that names no foreign project (the stranger keeps the power to block).
- **D10** The 409 of a blocked resource delete lists referrers of the same project only. Recommendation: yes.
- **D11** Size: D9/D10 add two tasks to an M package. Recommendation: keep them here (same function, same review focus).
  Alternative: move them to WP-075.

## Tasks
1. `ProjectService` (or a small `UriOverlapService` next to it): `overlaps(user, uri, namespace, element_uris)` → readable projects with
   the overlap kind and count (D2, D3). Single query per kind, no per-resource loop.
2. Importers (`base.py` `run`, all three kinds): add the overlaps to `report["warnings"]` before the dry-run exit; import proceeds (D1).
3. Project create/update with an own namespace: return the overlap as a non-blocking warning in the response (D4).
4. `LinkService.resolve_uri`: resolution order of D5; connected projects come from the existing relations, no new fields.
5. `by_scheme` / profile editor binding save: store `source` explicitly when ambiguous (D6).
6. `SeedCommand.handle`: URI check of D7 before the slug check.
7. Frontend: show the warnings in the import dialog's report step and the project form (i18n de + en, glossary wording).
8. Deletes (D9, D10): `ProjectService.delete` and `ResourceService.delete` detach links from other projects (`target` → empty,
   `target_uri` kept) inside the delete transaction; `ResourceService.delete` checks and lists same-project referrers only.
   Remove the two `@audit(8)` markers in `core/tests_audit.py`.
9. `docs/STATUS.md`, `CHANGELOG.md`; `docs/domain-model.md` § Identifiers: one line "URIs are not unique across projects; resolution
   order: …" (no new entity or field).

## Acceptance criteria
- Importing `conservationthesaurus.ttl` frozen twice under different slugs succeeds and the dry run reports the first project.
- A user who cannot read project A gets no warning about A's URIs.
- With a public frozen thesaurus and a private copy owned by someone else, a public documentation project's concept link resolves
  to the public thesaurus.
- With two public copies and no connection, the link stays unresolved; with the pinned profile bound to one copy, it resolves to that copy.
- The two audit tests for AUDIT-8 pass without their xfail markers: an unreleased project that a stranger's private project links to
  can be deleted (204), and a blocked resource delete names no resource of a project the caller cannot read.
- `make demo` on a DB that holds the seeds under other slugs loads nothing new.

## Tests required
Delete tests (project and resource, link from a readable and from an unreadable project, link survives as `{uri}`). Service tests for overlaps (readable/unreadable, each overlap kind, reused exception), `resolve_uri` order (each step and the private
case), seed skip; API tests for import and project create carrying warnings (allowed and denied: the overlap of an unreadable project is
not reported); vitest for the warning in the import report step.

## Out of scope
Refusing imports; marking a project as "canonical" (would need a new field: open question first); importing a newer edition into an
existing frozen project as a new release (own package, see Q51); cleaning existing databases.

## Review focus
No existence leak of private projects through warnings, error messages (incl. the delete 409) or link targets; `resolve_uri` never links into a project the
writer could not read; query count of the overlap check on large imports (1000+ concepts).

## Review
2026-11-12 · Claude Opus 5.5 (batch WP-075/072/074/096; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
- **F1 (small, fixed)** `backend/core/services/links.py` `resolve_uri`: connected and public matches came from one query capped at 20
  rows without order, so 20 public copies of a URI (any logged-in user can create them) could crowd the connected match out: the link
  stayed unresolved, or with two connected copies one of them won instead of "ambiguous". Fix: one query per step, two rows each
  (connected first, then public); `MAX_MATCHES` removed. Test: `tests_uri_overlaps.py::test_many_public_copies_do_not_hide_the_connected_one`
  (fails on the old code).
- Checked without findings: overlaps only see `visible_projects` (titles fetched for those ids only), three queries on large imports;
  warnings are not stored in `import_report`; the delete 409 names same-project referrers only; foreign links are detached inside the
  delete transaction; connections are filtered by the writer's readable projects (explicit binding sources included); seeds skip by
  URI only for ownerless projects; ADR-0023 wording in the notice (titles, no URIs), de + en.
- Note (not a finding): `fix_ambiguous` and `ProjectConnections._bound` call `VocabularySourceService.matching` per binding, which
  lists all sources each time; fine for today's profile sizes.

Verdict: **pass** (F1 fixed in the review session).

## Human steps
None (D1–D11 answered).
