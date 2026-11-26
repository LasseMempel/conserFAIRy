# WP-219: Continue own work at conserFAIRy addresses

Status: draft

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
- Forms (profile files) made for the old addresses: WP-223.

## Tasks
1. Import payload: `addresses: "file" | "conserfairy"` (default `file`), only with mode `continued` (else 422,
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
no addresses to move). The dialog (WP-222). Form files (WP-223).

## Review focus
No old URI is kept as a `local_id` (own) after the move; refs to entries outside the namespace are left alone; the dry run
writes nothing.

## Decisions
- D1 **When the move happens.** (a) An action on an existing project ("Move to conserFAIRy addresses"): "continue my own work"
  publishes the imported file as version 1 at once (ADR-0020), so "before the first release" is never true for these projects; the
  action would have to delete that first version (ADR-0004 says versions are never deleted, needs an amendment) and refuse while
  any form, data model or vocabulary binding uses it. Grows to two M packages. (b) **A choice in the import dialog**
  ("keep the file's addresses / give everything conserFAIRy addresses"); an already imported project is re-imported (members,
  comments and edits since the import are lost). One M + two S, no release is deleted.
  **Recommendation: (b).**
- D2 **How the old address is kept.** (a) **As a match on each entry**: terms `skos:exactMatch`, classes `owl:equivalentClass`,
  properties `owl:equivalentProperty`, visible and removable in the entry, exported; plus the mapping list in the import report.
  (b) only in the import report (exports forget the old address; tidy for placeholders, lost for real old URIs). (c) `owl:sameAs`
  for all (wrong for classes in OWL DL). **Recommendation: (a)**; a placeholder match can be removed by hand.
- D3 **ADR text.** With D1 (b) ADR-0020's table gets one footnote ("continued at conserFAIRy addresses"), no new ADR; ADR-0002 is
  unchanged (re-minting with a match is already its rule for copied terms). **Recommendation: footnote at Approve.**
- D4 **Form files written for the old addresses** (WP-223). (a) In this batch: such a file imports against the moved data model
  (old addresses translated through the matches of D2 a; needs D2 a). (b) Later: forms for a moved model are rebuilt in the
  form designer or their file is edited by hand. **Recommendation: (a)**, otherwise "every kind" stops at forms.

## Human steps
None.

## Result

## Review
