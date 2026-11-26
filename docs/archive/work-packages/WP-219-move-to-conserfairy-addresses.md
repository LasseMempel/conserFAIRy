# WP-219: Continue own work at conserFAIRy addresses

Status: done

Tier: strong+review   ·   Depends on: WP-221   ·   Size: M (one commit series)
<!-- +review: changes the import parsers' use case (`backend/core/services/importers/`) and the import endpoint. -->

## Goal
A vocabulary or data model file imported as "continue my own work" can get conserFAIRy addresses instead of the file's
(e.g. `example.org` placeholders): every own entry gets a minted notation in the conserFAIRy namespace, and its old URI is kept as a
match (D2). The base release then already carries the new addresses (Q177). Backend and API; the dialog question is WP-222.

## Read first
`docs/adr/0020-import-modes-and-namespaces.md` § What gets a new URI; `docs/adr/0032-own-and-foreign-by-namespace.md` § Decision 2, 5;
`backend/core/services/importers/base.py` (`ProjectImportService.run`, `_namespace`, `refuse_kept_inside`);
`backend/core/services/importers/vocabulary.py`; `backend/core/services/importers/ontology.py`; `backend/core/api/imports.py`;
`backend/core/schemas/skos.py` (`exactMatch`), `backend/core/schemas/owl.py` (`equivalentClass`, `equivalentProperty`);
`docs/open-questions.md` Q177.

## Seams
- `{ref}` values inside the file (broader, subClassOf, domain/range, inverseOf, replaced_by) point at the old ids: the re-addressing
  maps them before `bulk_create`, so `ResourceLink` rows are written once with the new ids; `core/tests_imports.py`,
  `core/tests_ontology_import.py`.
- Entries outside the file's namespace (e.g. `foaf:Person`) are not own and keep their URI (foreign, ADR-0032); test.
- Base release (`ReleaseService.create_base`) snapshots the new addresses; the file's `owl:versionIRI` is dropped (it named the old
  namespace; the conserFAIRy version IRI applies); `core/tests_version_iris.py`.
- URI overlap and platform-URI checks (`refuse_platform_uris`, `_overlaps`) run on the old URIs only as matches, not as kept
  addresses; `core/tests_uri_overlaps.py`.
- Import report: one mapping list old URI → new notation (shown and downloadable by WP-222); the API schema grows → `make api-check`.
- Forms build on the base release, which already has the new addresses: nothing to translate (D4).

## Tasks
1. Import payload: `addresses: "file" | "conserfairy"` (required with `continued`; the dialog's default is `conserfairy`, WP-222), only with mode `continued` (else 422,
   `import.addresses_mode`). Vocabulary and ontology importers; profile imports refuse it (they mint no element URIs).
2. In `ProjectImportService`: with `conserfairy`, namespace = None (conserFAIRy), project `uri` and version IRI not kept; every item
   whose URI lies in the file's namespace gets a fresh notation (`NotationGenerator`, one batch), its `{ref}` targets are remapped,
   and the old URI is added as a match (D2). Kept `skos:notation` values stay in `data.notation`.
3. Report: `addresses: [{old, notation}]`, ordered as in the file.
4. Domain model: no new field (the match lives in `data`, the list in `import_report`); describe the option in ADR-0020's table
   footnote only if D3 asks for an amendment.
5. Tests; `docs/STATUS.md` (Imports line), `CHANGELOG.md`; error code i18n (de + en); `make api-check`.

## Acceptance criteria
- A `continued` vocabulary from `example.org` with `conserfairy` has only notation local ids, each concept with
  `skos:exactMatch <old URI>`, broader links intact, and a base release whose RDF names only conserFAIRy URIs.
- A `continued` data model the same, with `owl:equivalentClass` / `owl:equivalentProperty` to the old URIs; `foaf:Person` from the
  file stays foreign with its URI.
- `addresses=conserfairy` with mode `frozen` or `reused` → 422.

## Tests required
pytest: vocabulary and ontology as above; refs remapped; foreign entries kept; dry run returns the mapping and writes nothing;
the import endpoint allowed (logged-in user) and denied (anonymous) with the new field.

## Out of scope
Moving an existing project after import (D1 a). Documentation records (always notations, ADR-0031; the CSV import WP-041 has
no addresses to move). The dialog (WP-222). SHACL files naming the old addresses (D4).

## Review focus
No old URI is kept as a `local_id` (own) after the move; refs to entries outside the namespace are left alone; the dry run
writes nothing.

## Decisions
- D1 **When the move happens.** **Decided 2026-11-26 (human): a choice in the import dialog** (WP-222). No action that moves an
  existing project, also not later: others building on a published version must never restrict what the owner can do, so the
  case is avoided; a late fix is an export imported again.
- D2 **How the old address is kept.** **Decided 2026-11-26 (human): as a match on each entry** (terms `skos:exactMatch`, classes
  `owl:equivalentClass`, properties `owl:equivalentProperty`; visible, removable, exported) plus the mapping list in the report.
  The dialog says how many matches it writes (WP-222); a match whose entry changes meaning is checked on edit (WP-207, Q181).
- D3 **ADR text.** **Decided 2026-11-26 (human): footnote in ADR-0020** (written), ADR-0002 unchanged.
- D4 **Form files written for the old addresses.** **Dropped 2026-11-26 (human)**: forms build on a version, and the version
  already carries the new addresses; only outside SHACL files would name the old ones.

## Human steps
None.

## Result
- `core/services/importers/addresses.py` (`AddressMove`, `remap`): re-addresses the mapped file before the project is created;
  `ProjectImportService.choose_addresses` checks the choice; `match_fields` on the vocabulary and ontology importers.
- The `namespace` field keeps its meaning (the file's namespace, confirmed or detected) and decides which entries move; the
  project itself gets none.
- Not done: a kept `skos:notation` does not stay in `data.notation` on moved entries; `clean_batch` drops it for every
  notation id (ADR-0011) → Q183. Re-importing a file whose addresses are already conserFAIRy addresses is refused by the
  namespace check, as before (not in scope).

## Review
2026-11-26, reviewer Claude (fresh session). Diff `reviewed..HEAD` (batches "Move to conserFAIRy addresses" and "Namespaces of any scheme"); `make tested` confirms the batch-end run covers HEAD.
- Seams looked at: `ProjectImportService.run` (move before `refuse_platform_uris`, `prepare`, `_project_data`; project `uri`
  and version IRI dropped, `kept_uris` and `_overlaps` skip the file IRI), `AddressMove.remap` against `Ref` (`extra="forbid"`, so
  `{"ref"}` is the only in-project shape; mapper `mapping.py:157`), deprecations remapped, `api/imports.py` (`getattr`, profiles
  have no field), `seed.py --addresses`. Dry run: everything after `AddressMove` runs inside the rolled-back transaction.
- Review focus holds: moved entries have notation local ids only (`tests_import_addresses.py`), foreign entries keep their URI,
  the dry run writes nothing; endpoint allowed and denied tests present.
- Findings: none. Verdict: **pass**.
