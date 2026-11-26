# WP-224: Namespaces of any scheme (`tag:`, `urn:` …)

Status: done

Tier: strong+review   ·   Depends on: WP-221, WP-219   ·   Size: S (one commit series)
<!-- +review: changes the namespace input of the project and import endpoints and importers/base.py (AGENTS.md § Security-sensitive areas). -->

## Goal
A file whose own addresses use another scheme (`tag:example.org,2026:`, `urn:example:voc:`) can be continued as the project's
own work in its namespace, keeping its addresses (Q182, human 2026-11-26). "Start a new work" with conserFAIRy addresses stays
the default path; this only adds the choice to keep such addresses. New entries in such a project get addresses under that
namespace, which no browser opens (accepted: the person chose to keep them).

## Read first
`docs/archive/decided-questions.md` Q182; `docs/adr/0002-uri-policy.md` § Decision; `backend/core/schemas/projects.py`
(`ProjectUri`, `Namespace`, `_check_namespace`); `backend/core/services/identifiers.py` (`SCHEME`, `UriBuilder.namespace_uri`,
`project_uri`); `backend/core/services/importers/base.py` (namespace check); `backend/core/services/uri_overlaps.py`
(`_derived`, `_same_namespace`); `backend/core/services/exporters/output.py` (prefix binding).

## Seams
- `Namespace` / `ProjectUri` are read by project create/update and the ontology and vocabulary imports: `core/tests_projects.py`,
  `core/tests_ontology_import.py`, `core/tests_vocabulary_import.py`, `core/tests_platform_uris.py`.
- `UriBuilder.project_uri` / `namespace_uri` (every exporter header, the resolver only for platform URIs): `core/tests_identifiers.py`,
  `core/tests_ontology_export.py`.
- Overlap check at import (`uri_overlaps.py`): `core/tests_uri_overlaps.py`.
- Browser: namespace fields show the server's error (`create-project-fields.tsx`, `mode-questions.tsx`); addresses of other
  schemes are shown as text, not links (`safeHttpUrl`), unchanged.

## Tasks
1. Namespace rule: any `scheme:` (the `SCHEME` of WP-221) instead of http(s) only, still refusing platform look-alikes and the
   IRI-excluded characters (`is_valid_iri`, ADR-0018). End rule: `/` or `#` as today; for schemes other than http(s) also `:`.
   Codes and messages (de + en) updated.
2. Project address: a namespace ending with `:` has no derived project URI (`tag:example.org,2026` is not a valid `tag:`).
   An import keeps the file's ontology/scheme URI; creating such a project by hand asks the person to type one (required when
   the namespace ends with `:`, refused with a coded error otherwise; de + en).
3. Overlap check: an exact match of a `tag:`/`urn:` namespace is found; a test.
4. Export: Turtle and RDF/XML with a namespace ending in `:` parse back to the same graph (prefix binding in `output.py`); a test.
5. Import: namespace detection may find none for such files; the existing hint covers it (`import.namespace_hint`); a test that a
   typed `tag:` namespace is accepted for "continue my own work" with "keep the file's addresses" (WP-219).
6. pytest: a `tag:` ontology continued in its namespace: its elements are own and editable, a new entry gets
   `tag:example.org,2026:<notation>`, release and OWL export keep both; the same for a `urn:` vocabulary.
7. `docs/STATUS.md` (Platform URIs line: drop "namespaces stay http(s)"), `CHANGELOG.md`; the glossary only if a new word is needed.

## Acceptance criteria
- Continuing a `tag:` file in `tag:example.org,2026:` keeps every address; the elements are own on server and browser.
- `javascript:` and other non-addresses stay refused where ADR-0018 asks (namespace input, `{uri}` values stay `HttpUri`).

## Tests required
As in Tasks 3–6.

## Out of scope
Resolving such addresses (`/id/` serves conserFAIRy addresses only); validating that a scheme is registered (IANA); links for
non-http addresses in the browser.

## Decisions
- D1 (Task 2, human 2026-11-26): a namespace ending with `:` takes its project address from the imported file; created by hand, the person types it.

## Human steps
None.

## Result
- Namespace and project address take any scheme: `Address` (`core/schemas/fields.py`): http(s) as `HttpUri`, other schemes as an
  IRI (`is_iri`, ADR-0018) with something after the scheme; `NOT_ADDRESSES` (`about`, `blob`, `data`, `file`, `javascript`,
  `vbscript`) are refused (`text.address`). `ProjectUri` now builds on `Address`, so a typed `tag:` project address is accepted;
  `{uri}` values stay `HttpUri`. End rule in `_check_namespace`: `/` or `#`, outside http(s) also `:`.
- `ProjectService._require_uri` (create, update, and imports through `create`): a namespace ending with `:` needs a stored
  project address, else `project.uri_required` (field `uri`). A `continued` import keeps the file's IRI; a `reused` import into
  an own namespace ending with `:` is refused with the same code (it gets no file address by design and the import dialog has
  no address field) — the person picks a `/` or `#` namespace or conserFAIRy addresses.
- Browser: the create dialog shows "Web address of the project" under "Advanced" only while the prefix ends with `:`
  (`needsProjectUri`, `lib/new-project.ts`); required then, sent as `uri`, server errors at the field.
- No change was needed in `output.py` or `uri_overlaps.py`: rdflib binds `tag:` prefixes itself and Turtle and RDF/XML parse
  back to the same graph; the overlap check already matches stored namespaces exactly. Both are now tested.
- Tests: `core/tests_scheme_namespaces.py` (new: rule, project address, a continued `tag:` ontology and `urn:` vocabulary through
  edit, mint, release and export, round trip, overlap, the missing-namespace hint); cases in `tests_error_codes_services.py`;
  vitest in `create-project-dialog.test.tsx`. Rewritten: the expected `project.namespace_end` text in `tests_error_codes.py`
  (message changed); in `tests_schemes.py` the refused `ftp://` namespace became `javascript:` (any scheme is allowed now, found
  by the batch-end `make test`); the stale comment in `tests_absolute_ids.py`. Nothing deleted.
- Cleanup in the changed function: a doubled `@transaction.atomic` on `ProjectService.update` removed.

## Review
2026-11-26, reviewer Claude (fresh session). Diff `reviewed..HEAD` (batches "Move to conserFAIRy addresses" and "Namespaces of any scheme"); `make tested` confirms the batch-end run covers HEAD.
- Seams looked at: `Address` (`schemas/fields.py`) under `ProjectUri`/`Namespace` (project create/update, both imports via
  `base.py:_namespace`); `_require_uri` on create and update (cleared `""` becomes None first, so dropping the address is refused);
  `UriBuilder.namespace_uri`; project addresses of other schemes render as text (`ExternalLink` uses `safeHttpUrl`).
- Acceptance: `javascript:`, `data:`, `file:` … refused as namespace and project address (`NOT_ADDRESSES`, tests in
  `tests_scheme_namespaces.py`); `{uri}` values stay `HttpUri`.
- Findings: none. Verdict: **pass**.
