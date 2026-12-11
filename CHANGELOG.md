# Changelog

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Publishing: README and e2e flows (2026-12-11)
- README rewritten for the public repository: what works, short setup, tests, docs, licence.
- e2e (`frontend/e2e/setup.spec.ts`) follows the KuR form since WP-172/WP-227: import counts (34 classes, 90 properties; 155 fields), form version 0.4, `newRecord(page, kind)` picks the page; record identifier and language on the documentation record page, the stored term on the object page. All five flows pass again.

### WP-227: Relations without modes (2026-11-30)
- A field's `nesting` is gone (ADR-0028 § 3 as amended): an entity field to a class with a page links records, stored in this record (last step forward) or read back from the target records (inverse; their page holds the forward field), else it is a part. `ProfileTree(fields, pages)` derives it (`TreeNode.relation`: `part` | `here` | `there`); `ProfileSchemaBuilder`, `RecordValidator`, `FormView` and the RDF writer take the pages of their profile or snapshot.
- Profile checks: a `PUT` with `nesting` is 422 (extra field); `profile.path_through_page` (a path continues behind a page), `profile.inverse_link_in_part` (an inverse link to a page after a part), `profile.list_back_reference_missing` (kept); `profile.entity_nesting` → `profile.entity_target`; `profile.nesting_not_entity` and `profile.list_target_missing` are gone.
- Record schemas: `ui:nesting` → `ui:relation` (`part` | `records`, `SCHEMA_VERSION` 9). SHACL: the writer drops `cfy:nesting`; the reader ignores it with a note and maps a `sh:node` to a root shape as a relation; the import report counts `relations.stored_here` / `stored_there`.
- Designer: the mode picker is gone; field settings say what a relation is and offer "open the page" or "give it its own page" (D2: the fields inside move to the new page, each once); a relation read back from a page gets the forward field there on every change. Technical details show the derived relation.
- Seeds (D3): `build.py` writes no `cfy:nesting` (KuR shapes regenerated, no other change); the measure stores its interventions (`hatEingriff`) and the sampling its sample (`entnommeneProbe`), the other side reads them back; `kur-example.json` and `kulturerbe-formular.ttl` follow. Dev databases need a reseed (stored profiles with `nesting` no longer validate).

### WP-172: A form has no start page (2026-11-30)
- `Profile.default_class` is gone (migration 0013), with `ProfileContent.default_class`, the `profile.default_class_unknown` check, `ProfileOut`/`ProfileUpdate.default_class` (a `PUT` with it is 422, extra field) and the release snapshot key. Pages keep the order they were added (D2); `class_form()` and `PinnedProfile.form()` need the class.
- `POST profile` takes `class` (the first page) instead of `default_class`; an unknown class is `profile.class_unknown`. `POST …/records` and `GET …/records/schema` without `class` answer 422 `record.class_unknown`. `GET profile/schema` is dropped (D3).
- SHACL: the writer writes no `cfy:defaultShape` but `sh:order` (page order) on each root shape; the reader orders root shapes by it (then IRI) and ignores `cfy:defaultShape` without a note.
- Records page: one main button "New record" lists every page (one page: "New <page>" directly); `records/new` without a page lists them (D1). Designer: no "first" badge, opens on the first page.
- Seeds: KuR shapes regenerated (no `cfy:defaultShape`, `sh:order` with the object first); Bad Dürkheim example: form without `cfy:defaultShape`, site records name their class.

### WP-237: Records page toolbar on the tab row, larger graph (2026-11-27)
- On a documentation project's Records tab, Table/Graph, "Download all" and the new-record button sit on the tab row, right of
  Records · Overview · Versions · Members, in both views; the table's filters stay above the table.
- The graph's trail, steps, search and "List" lie over the top of the canvas, and the graph (records and classes) fills the window
  height instead of a fixed 32rem.

### WP-236: Data model graph side panel (2026-11-27)
- The classes graph of a data model has the same "List" button and side panel: the search on top, below it the classes of this
  data model and, per data model it builds on, "CIDOC CRM (n)". A click focuses the class and selects it. Hiding stays with the
  filters above the graph.

### WP-235: Graph side panel, records graph first (2026-11-27)
- The documentation graph has a "List" button: a narrow panel with the search on top and the records grouped by the classes of
  the form ("Sites (3)", "Institutions (2)"); a click selects the record in the graph. The panel is closed at first and its
  state is remembered in the browser; while it is open the app sidebar steps aside and comes back afterwards (not saved).
- Per class an eye hides its records and their lines; a switch hides vocabulary terms and web addresses. The selected record
  always stays. Filters are not remembered.

### WP-234: Documentation graph: any number of steps and the whole project (2026-11-27)
- The documentation graph shows 1, 2, 3 steps or "All" around the selected record (the data model graph shares the selector),
  and "Whole project" shows every record and what it links to, also records that are not linked to each other.
- The graph opens with the whole project; a project too large to show at once (more than 500) starts on its most connected
  record with 2 steps and says so, and "Whole project" shows that note instead of a cut picture.
- `GET /api/projects/{slug}/graph`: `depth` 1–50, `id` optional (whole project), cap 500, new field `too_large`.

### WP-233: `make dev` stops the backend with it (2026-11-27)
- Ctrl-C in `make dev`, or closing its terminal, now also stops the Django dev server (before, its autoreloader child kept
  port 8000, and the next `make dev` failed with "That port is already in use"). `dev.sh` runs the backend in its own
  process group and stops the whole group.

### WP-232: Bad Dürkheim example (2026-11-27)
- Second example in `fixtures/examples/kulturerbe/`, from the NFDI4Objects use case Bad Dürkheim (real public data, GDKE
  Rheinland-Pfalz, CC BY 4.0): vocabularies "Fundstellentypen" (8 concepts) and "Epochen" (9), a thin CIDOC CRM data model
  (site, institution, 26 properties), a site form (29 fields, site type and period picked from the two vocabularies, authorities
  picked as institution records) and the documentation project with three sites.
- `make badduerkheim [ORCID=<iD>] [STACK=1]` loads it: vocabularies, data model and form editable (`continued`, the file's
  addresses), all in the organisation `gdke`; with `ORCID` that person is admin of `gdke` and owner of the five projects.
- New `manage.py adopt_projects <slugs> --owner <ORCID> [--organisation <segment>]`: makes a person owner of seeded projects and
  moves them into an organisation they administer; refused for a project with entries whose addresses would move.

### WP-231: Graph view of a documentation project (2026-11-27)
- The records page switches between "Table" and "Graph" (table first, remembered per project). The graph starts on the most
  recently changed record and shows what it links to and what links to it: records, terms and web addresses; outer ones are
  marked "in another project" or "web address".
- Clicking a node moves the focus there and loads its neighbourhood; on a term the graph shows the records of this project that
  use it. Each node's menu has "Open" and "Focus here"; a web address shows only in the technical details.
- The focused node's plain values appear as small leaves around it (at most 12, the rest on its page); the search above the graph
  finds any record of the project.

### WP-042: The neighbourhood of any entry, graph endpoint (2026-11-27)
- New `GET /api/projects/{slug}/graph?id=<local id>&depth=1|2`: nodes (entries of the project, outer entries, addresses) and
  lines (every stored link, both directions) around one record, term, class or property; at most 150 nodes, `truncated` when cut.
- Outer entries of unreadable projects are addresses without a name; links from unreadable projects are not shown or counted.
- `ConnectionsService` shares its property names and labels (`PropertyNames`) and entry names (`EntryNames`) with the graph.

### WP-226: Data model views: table or graph, one at a time (2026-11-26)
- The classes and properties pages of a data model show the class graph or the table at full width instead of side by side
  (WP-129), chosen with the view switch of vocabularies ("Graph" / "Table", de + en); one choice per data model for both pages,
  remembered in the browser (view kind `model`), the graph first.
- `OntologySplitView` → `OntologyViews` (`components/ontology/ontology-views.tsx`); the graph stays lazily loaded, only in the
  graph view. The selection (`?item=`) survives a switch: a row picked in the table is the graph's first focus.
- Tests: `test/graph.ts` gains `storeModelView` and `switchModelView`; table tests store the table view first.
  Rewritten: "puts the table first and the graph beside it" (class-table) → one view at a time, remembered, graph first;
  "shows the table and the whole graph together" (class-graph) → the graph alone by default (both asserted the replaced
  side-by-side layout). New: the properties page keeps a property picked in the table highlighted after switching to the graph.

### WP-224: Namespaces of any scheme (Q182, 2026-11-26)
- A file whose own addresses are `tag:` or `urn:` can be continued in its namespace and keeps every address; its entries are own
  and editable, new entries get addresses under that namespace (no browser opens them; accepted).
- Namespace rule (`Address`, `_check_namespace`): any scheme except ones that run or embed content (`javascript:`, `data:` …);
  ends with `/` or `#`, outside http(s) also `:`. A namespace ending with `:` needs the project's own address
  (`project.uri_required`): an import keeps the file's, the create dialog asks for it under "Advanced".
- Tests for the overlap check and the Turtle/RDF/XML round trip of such namespaces; texts de + en.

### WP-225: Keep the file's codes when entries move to conserFAIRy addresses (Q183, Q184, 2026-11-26)
- An imported entry keeps the code the file gave it (`skos:notation`) as its stored code, also when it moves to a conserFAIRy
  address (the address uses the minted notation). New `FileCodes` (`core/services/file_codes.py`), used by `clean_batch`: a
  code equal to its own local id is dropped (derived); a code shared by entries of the file, equal to another entry's local id
  or to a code already in the project is stored on none of them (Q184).
- Minting avoids stored codes (`NotationGenerator.taken`, `claim`, `generate`; `batch` skips the file's codes). An edit can
  no longer change, add or drop a code (`resource.notation_fixed`), on kept addresses too.
- Vocabulary import field `codes: file | conserfairy` (only with `addresses=conserfairy`, else `import.codes_mode`); report
  `codes` (`kept`, `repeated`, `unusual` with `_total`) for every import that stores file codes; moved entries name their
  `file_code`.
- Import dialog: "Keep the file's codes (recommended)" / "Use conserFAIRy codes too" under conserFAIRy addresses (vocabularies),
  reset with the addresses answer; the check names repeated and unusual codes in one line; the "New addresses" CSV gets a
  `file_code` column when codes were kept.

### WP-222: The addresses question in the import dialog (Q177, 2026-11-26)
- "Continue my own work" (vocabularies, data models) asks "Which web addresses should the entries have?": conserFAIRy
  addresses (default) or the file's (for addresses published elsewhere, fixed); the file's prefix only in the technical details.
  The answer resets when the mode changes and goes into check and import (`addresses`); the "continue" hint no longer promises
  the original addresses.
- The check names how many entries keep their old address as "same as". After an import that moved entries, the dialog shows
  "New addresses" (count, CSV download built in the browser, table old → new in the technical details) until "Continue";
  report keys `addresses`, `old`, `notation` are labelled. The dry run's mapping is not offered (its notations are not kept).
- `lib/csv.ts` (`toCsv` with formula cells defused, `downloadText`); `ImportFlow` split into the form and the done view.
- Tests: `import-flow.test.tsx` (six new), `new-addresses.test.tsx`, `lib/csv.test.ts` (new).

### WP-219: Continue own work at conserFAIRy addresses (Q177, 2026-11-26)
- Vocabulary and data model imports take `addresses` (`file` | `conserfairy`), required with mode `continued` and refused
  otherwise (`import.addresses_missing`, `import.addresses_mode`, de + en); profile imports refuse it. With `conserfairy` every
  entry inside the file's namespace (confirmed or detected) gets a minted notation, references to it follow before anything is
  stored, and its old URI becomes a match (`skos:exactMatch`, `owl:equivalentClass`, `owl:equivalentProperty`). Entries outside
  the namespace stay foreign with their URI. The project lives at conserFAIRy addresses (no namespace, no kept project URI),
  the base release drops the file's version IRI, and the report lists `addresses: [{old, notation}]`.
- Platform-URI and overlap checks see the old URIs of moved entries only as matches. Seeds: `--addresses` option.
- Until WP-222 adds the dialog question, the import dialog's "continue my own work" is refused (the field is missing).
- `NotationGenerator.batch` mints distinct notations for a project with no resources yet.
- Tests: `core/tests_import_addresses.py` (new); existing `continued` callers in eleven test modules pass `addresses="file"`.

### WP-221: One rule for which local ids are full addresses (Q180, 2026-11-26)
- Server and browser agree: a stored local id that starts with a scheme (`tag:`, `ftp:`, `urn:`, `http:` …, RFC 3986) is a kept
  address, everything else a notation. Before, the server knew only `http://`, `https://` and `urn:`, so a `tag:` element was
  editable and got the namespace prefixed in releases while the browser showed it as foreign. It is now foreign on both sides,
  written as it is in releases and the OWL export, and its own RDF download (`resources/item/rdf?id=`) accepts it.
- `KEPT_URI` (the ORM filter for namespace changes) moved next to `is_absolute_uri` and uses the same pattern.
- Tests: `core/tests_absolute_ids.py` (new; shared case list `frontend/src/test/fixtures/local-ids.json`, also read by
  `lib/resources.test.ts`); `core/tests_entry_rdf.py`: `javascript:alert(1)` is now a well-formed unknown address (404) instead of
  a refused id (422), refused ids get `:x` and `tag:a"b`.

### WP-206 review fix: no foreign copy inside the own namespace (Q179, 2026-11-26)
- Taking classes or properties, building on a version, and importing a file as "reused" are refused (`reuse.inside_namespace`,
  de + en) when the copied addresses lie inside the project's own namespace: they would count as own and become editable.
- A namespace change is refused also when it would turn a taken foreign entry own, not only a kept own one foreign; the change now
  takes the project row first, so a take or release committed meanwhile is seen by the check.
- Tests: `TestInsideTheOwnNamespace` (`core/tests_ontology_reuse.py`), two `TestNamespaceChange` cases (`core/tests_projects.py`),
  the reused-import case in `core/tests_ontology_import.py`.

### WP-211: Who a data model belongs to, where data models are chosen (2026-11-26)
- Every project response names the owners of a personal project (`owners`: name and ORCID iD, earliest first, without empty
  names; none for an organisation's project). The project list loads them in one query.
- "Based on" and the release picker ("Build on a data model", new project "based on") show them after the title: "Anna M., Ben K.
  +2", the organisation for an organisation's model; under the choice each named person has the ORCID icon linked to the record,
  the full iD on hover (ADR-0023 as amended). Two personal copies titled alike can now be told apart.
- Privacy notice (de + en): owners of public projects are shown to everyone with their name and a link to their ORCID record.
- Theme tokens `--orcid` / `--orcid-foreground` (ORCID brand colours) in both themes.
- Tests: `TestOwners` in `core/tests_projects.py`; new cases in `builds-on.test.tsx`, `based-on.test.tsx`, `privacy-text.test.tsx`.

### WP-206: Own and foreign follow the namespace; every data model may build on others (2026-11-26)
- An entry is the project's own when its address lies in the project's namespace (minted ones, and kept addresses inside it);
  every other entry is foreign: read-only, removable, extended through own subclasses (ADR-0032). The server's writes, the OWL
  export and the browser share this rule; no check reads the origin `reused` any more.
- Every data model that is not a read-only copy may add "Builds on" later and take classes and properties from it, so a model
  started empty can add CIDOC CRM and pick CRM classes in "Based on". A read-only copy answers `reuse.read_only`, other kinds
  `reuse.wrong_kind` (`reuse.not_reusing` is gone). Creating a data model that builds on another keeps the origin `new`.
- Before the first release, the namespace can no longer change so that kept own entries would lie outside it
  (`project.namespace_fixed`). A continued file with copies of foreign entries (e.g. `foaf:Person`) shows them read-only.
- Tests: new cases in `core/tests_resources_service.py`, `core/tests_ontology_reuse.py`, `core/tests_projects.py`,
  `core/tests_ontology_import.py`, `src/lib/resources.test.ts` (new) and `builds-on.test.tsx`. Rewritten (replaced behaviour):
  `test_only_reusing_ontologies_take_elements` (now frozen and other kinds are refused), the origin asserts on create with
  "build on" (now `new`), and the Based on test "an ontology not created to build on others offers only its own classes"
  (now: a `new` model offers the published models, a frozen one only its own). New Q179.

### WP-218: KuR seed file in the app's SHACL layout; URI and term fields with parts (2026-11-26)
- **Seed change (Q109, Q171):** `fixtures/seeds/kur-shapes.ttl` is regenerated by `fixtures/build/build.py` in the WP-213 layout:
  value rules in their own shapes (Violation, term fields Warning), counts by obligation. An outside validator (pyshacl) on the seed
  file now gives the example records the same levels as the app's completeness check. Fields, obligations and choices are unchanged
  (import snapshot unchanged); the example project is unchanged.
- SHACL export (Q172 b): a URI or term field with parts reports a missing address by its obligation, a value that is no address as a
  violation and free text in a term field as a warning, the same as the record form. The import reads it back.
- Record RDF: free text in a term field with parts is kept on the field's node (was dropped).
- Tests: new cases in `core/tests_severity.py`, new seed test in `core/tests_demo.py`. Q171 and Q172 (b) decided; new Q174.

### WP-213: Two severity levels, the same in the form and in the check report (2026-11-25)
- Every problem a record can have is a **violation** or a **warning**, the same in the record form, the records list and the
  completeness check. A mandatory field left empty, a value of the wrong kind or one outside the form's rules is a violation; a
  recommended field left empty, free text or a term from another vocabulary is a warning. Neither blocks saving, release or export.
  On screen: "needs attention" (red) and "note" (muted); the records list filters by either.
- SHACL export: each field writes its counts (severity by obligation) and its value constraints (Violation, term fields Warning)
  as two shapes on one path; qualified steps check only their class (`sh:not` inside `sh:qualifiedValueShape`). A value with
  parts (a number with its unit) is checked in `rdf:value` (Q167). The import reads both shapes back into one field.
- Completeness check: a nested part with only warnings is a warning (Q169). Number options already matched (Q170, test added).
- API: `Issue.level` and the records list's `issues=` filter are `violation` | `warning` (were `warning` | `info`). Stored issues
  of existing records change on their next write; reset dev databases.
- Tests: new `core/tests_severity.py`; AUDIT-16 marker removed. Level expectations rewritten, since the old levels are replaced:
  `tests_records.py`, `tests_record_links.py`, `tests_link_inheritance.py`, `tests_record_notations.py`, `tests_profile_schema.py`,
  `tests_demo.py`, `records.test.tsx`, `record-form.test.tsx`.
- New open questions Q171 (the KuR seed file still uses the old layout) and Q172 (sections in outside validators; URI fields
  with parts).

### WP-217: Data format decision — the three spikes compared (2026-11-25)
- `docs/archive/spikes/data-format.md` merges the reports of WP-214–216 for Q168. Recommendation: keep today's own JSON for records,
  forms, vocabularies and ontologies and keep the own form renderer; JSON-LD for forms is the only near candidate and is left for
  later. The faults all three spikes found are in our SHACL writer (Q167, new Q170 on number options, Q169).
- Docs only.
- Approval (human 2026-11-25): Q168 decided as recommended; Q167, Q169, Q170 added to WP-213; `backend/spikes/`, the `spike`
  dependency group (LinkML, 70 packages) and branch `spike/wp-216` deleted.

### WP-216: Spike — form-only approaches: a SHACL form renderer and ShEx (2026-11-25)
- Report `docs/archive/spikes/wp-216.md` for Q168. Neither a ready-made SHACL form (`@ulb-darmstadt/shacl-form`) nor ShEx is
  recommended. The renderer drops linked lists and back references (no inverse paths), shows raw addresses where our form
  shows names, and loses types, names and inverse links of the example records on save; it would add 412 npm packages. ShEx
  checks exactly what our SHACL checks, without warnings or coded messages, and has no maintained form generator.
- Spike code only on branch `spike/wp-216`; nothing in the app changed. New open question Q169 (severity of nested warnings).

### WP-215: Spike — LinkML as the one model behind every resource kind (2026-11-25)
- Report `docs/archive/spikes/wp-215.md` for Q168: LinkML is **not** recommended for any kind. For the KuR form, LinkML's
  generated JSON Schema accepts 13 of the 26 example records (a key with `-` is renamed). Its JSON-LD context reproduces none of
  the 26 records' RDF. Its SHACL reports 128 results where ours report 15: no inverse paths, no qualified shapes, step-class
  shapes merge, everything is a Violation. Vocabularies and ontologies lose their language maps. Only its handling of a value
  with parts (`rdf:value`) is worth copying: it is the Q167 fix.
- Spike code in `backend/spikes/linkml/` (skipped unless `uv run --group spike`). `linkml` sits in a new non-default `spike`
  dependency group, removed with the spike. It raised the shared lock's `pydantic` from 2.13.4 to 2.13.5.

### WP-038: Every conserFAIRy address opens (2026-11-25)
- Every published term, class, property, record, project and version address (`<BASE_URI>/<project>/<code>`,
  `<BASE_URI>/<project>/`, `<BASE_URI>/<project>/version/<v>`, with the organisation in front where there is one) now opens: a
  browser lands on its page in the app, a linked-data client (Turtle, JSON-LD, RDF/XML for data models) gets the published RDF.
  A `.ttl`, `.jsonld` or `.rdf` ending picks the format.
- Private, unpublished and unknown addresses answer the same "not found". The w3id rule to set up after deployment is in
  `docs/install.md`.

### WP-212: The linked data of one entry, shown in technical details (2026-11-25)
- Every term, class, property and record has its own linked data: under "Technical details" of its panel or record page, as
  Turtle text with downloads in Turtle and JSON-LD.
- Addresses: `/api/projects/{slug}/resources/item/rdf?id=<code or address>` and `/api/projects/{slug}/records/{id}/rdf`, each also
  under `…/releases/{version}/…` for the entry exactly as published (404 if that version does not hold it).
- The old record address `…/records/{id}/export` is gone (no alias).

### WP-047: One download address and file name for every kind (2026-11-25)
- Vocabularies, data models, forms and documentation projects all download under `/api/projects/{slug}/rdf` (current state) and
  `…/releases/{version}/rdf` (a published version), in Turtle and JSON-LD; vocabularies add the table of terms (CSV), data models
  RDF/XML.
- New: a form downloads its shapes (SHACL) from the form page and from each published version, exactly as published.
- Files are named `<project>[-<version>].<kind>.<ext>`, e.g. `kur-form-0.4.shacl.ttl`, `thesaurus.skos.jsonld`.
- The old addresses `…/export`, `…/releases/{version}/export` and `…/profile/shapes.ttl` are gone (no aliases); one record still
  downloads from its own address until WP-212.

### WP-214: Spike — JSON-LD as the stored and exchange format (2026-11-25)
- Report `docs/archive/spikes/wp-214.md` for the data format decision (Q168, WP-217): records, vocabularies and data models stored
  as JSON-LD read as exactly today's linked data, but only form shapes gain enough to be worth a further look; records would need
  extra stored data and would lose or hide dirty values silently.
- No app change; the conversion scripts and their tests live in `backend/spikes/jsonld/` until Q168 is decided.

### WP-076: The completeness check and the downloaded data agree (2026-11-25)
- A record the form calls complete now also passes the SHACL check in the app and in external validators: years, yes/no values
  and whole numbers are written with their type, values of fields that name what kind of thing they are (e.g. a creator that is a
  person) carry that kind, and empty values count as missing on both sides.
- A field with parts (e.g. a title with its language) now needs its own value when it is mandatory.
- Choices of number fields are stored in one form (`1.0` becomes `1`); a choice that is not a number of the field's kind is
  refused, never rounded. A text, number or date field at the end of a reversed property is refused (it cannot be written as
  linked data); a SHACL import lists it as unsupported, and reads multilingual text fields as plain text for now.

### WP-179: Data model downloads (2026-11-25)
- A data model downloads as OWL in Turtle, JSON-LD and RDF/XML (for Protégé and older tools): "Download all" on the classes page
  gives its current state, the menu of each published version gives that version exactly as published.
- The file holds the ontology header (title, licence, version and version IRI, and `owl:imports` with the version of every data
  model it builds on), every own class and property with all its fields, domains and ranges of several classes as one
  `owl:unionOf`, inverses once, and replaced elements as deprecated with their replacement. Elements taken in from another data
  model are only declared; they are defined at their source. Importing the file again yields the same elements.
- Private data models stay hidden from strangers; visitors of public ones are rate-limited as for other downloads.

### WP-036: Vocabulary downloads (2026-11-25)
- A vocabulary downloads as linked data (Turtle, JSON-LD) and as a table (CSV): "Download all" on the terms page gives its
  current state, the menu of each published version gives that version exactly as published.
- The linked-data file holds the concept scheme with its description and licence, every concept with all its properties, the
  derived broader/narrower, top concept, scheme membership and notation, and replaced concepts as deprecated with their
  replacement; importing the file again yields the same concepts.
- The table has one column per property and language (`notation,prefLabel@de,prefLabel@en,…,broader,…`, ADR-0007), `|`
  between values (a `|` inside a value is written `\|`), `deprecated` and `isReplacedBy` for replaced terms; cells that start with `=`, `+`, `-` or `@` get a leading `'` so spreadsheets do not run them.
- Private vocabularies stay hidden from strangers; visitors of public ones are rate-limited as for record downloads.

### WP-205: A linked list and a section on the same relation (2026-11-25)
- A form whose linked list and section (or reference) start with the same relation now exports SHACL in which each carries its own
  qualified value shape, so a complete record passes the check; before, the list's class was also required of the section's values.
- Record data of such forms names the section's key with its class (`^betrifftObjekt@KonservatorischeBedingungen`); forms without
  such a pair (the KuR form included) are unchanged.

### WP-209: One closed "More properties" in the form designer (2026-11-25)
- Adding a field (or picking the fields of a new page) lists the data model's own properties open and every property of the
  models it builds on in one closed group "More properties" / „Weitere Eigenschaften", sorted by label, instead of one
  "More from …" group per model. A search still opens it; "Reverse relations" stays its own group.
- The model a row comes from (title and version) is shown only in that row's "Technical details".

### WP-159: "Based on" in the ontology builder (2026-11-24)
- A class's and a property's edit form has "Based on" instead of "Subclass of" / "Subproperty of": the chosen parents as chips with
  the name of their data model, and "Based on …", which opens a dialog.
- The dialog shows one data model at a time as a tree: this one, the ones it builds on (the first is preselected), then every other
  data model with a published version you can read. Each tree holds only that model's own classes or properties; an entry based on
  another model is a top-level entry noting "a kind of … (model)". A search finds entries of all models at once by name or
  description and opens a hit in its model's tree.
- Picking from a model this one does not build on yet asks once, then builds on it and takes the entry in. Data models not created
  to build on others offer only their own classes and properties for now.
- API: the classes of a release (`GET …/releases/{version}/classes`) carry their `parents`; new
  `GET /api/projects/{slug}/releases/{version}/properties` lists a release's properties with their superproperties.

### WP-129: Ontology views side by side (2026-11-24)
- The classes and the properties page show a table with the class graph beside it (below it on narrow screens). Choosing a class in
  the table selects it and focuses the graph on it; clicking a class in the graph marks its row.
- The class table has search, sorting and an "is a kind of" column naming every parent, also those of CIDOC CRM and other data
  models, in plain words. The property table gets a "based on" column the same way; a relation's line in the graph names what it is
  based on and what is based on it when you point at it. On the properties page the chosen property's lines stand out.
- The class tree, the list/graph switch and dragging classes onto new parents are gone; parents change in the edit form, with
  "Move to…" or by connecting classes in the graph.
- The detail panel stays open beside table and graph; for a class, "Add property" comes first, "New child here" and "Move to…" are
  in the "⋯" menu.

### WP-208: Remove the CRM checks (2026-11-24)
- The ontology editor no longer checks classes and properties against CIDOC CRM: no hint badges in the class list and the property
  table, no hint count, no hint in the detail panel. CRM is built on like any other data model.
- Removed the endpoint `GET /api/projects/{slug}/ontology-checks` and its schema.

### WP-193: Ontology graph look (2026-11-24)
- The class graph lays classes out with their real sizes and keeps room for relation labels, so boxes no longer overlap.
- Kinds of classes look different, not by colour alone: classes of this data model on a plain card, kinds of term tinted with a tag
  icon, classes of a data model this one builds on muted with a book icon, classes outside it dashed. The legend names every kind
  the graph has.
- With "Show classes of the data models this builds on" off, only built-on classes that are just parents are hidden; one the data
  model relates to or took in on its own is drawn as part of it (read-only).

### WP-191: Graph context menu (2026-11-24)
- A class in the graph has a menu: "⋯" on the selected class, right-click or a long press on any class of the project. It holds
  "Show details", "Focus here", "New child here", "Add property", "Move to…", "No longer in use…" and "Delete…" (a copy taken from a
  built-on data model: "Remove from this data model…"); viewers get only the first two, classes outside the project none.
- A click or right-click on an edge opens "Open relation" / "Remove…"; removing still asks to confirm (and which end, where needed).
- In the graph view the detail panel shows only "Edit" and leaves the graph usable; the list view keeps every action.

### WP-178: One graph component with focus and search (2026-11-24)
- New shared graph component (`components/graph/`): the focused node with the nodes one relation away (a switch adds a second
  step), a breadcrumb back through earlier focuses, "Show the whole graph", and a search over node labels that focuses and selects
  the hit. The class graph runs on it.
- The class graph starts focused on the selected class, else shows every class (at most 150). A focus follows relations only;
  "is a kind of" is drawn between shown classes but pulls in no parents. "Show more" on a node is gone.
- The search respects the switches (classes no longer in use, classes of built-on data models); targets outside the project are
  not found.

### WP-204: My organisations in the sidebar, new project from the organisation page (2026-11-24)
- The sidebar lists the caller's organisations under "My organisations" (below "My projects"), all of them, linked to their pages;
  it shares the "Belongs to" query, so no extra request.
- Members and admins see "New project" on their organisation's page; the dialog opens with that organisation under "Belongs to"
  (still changeable). The project list's dialog still starts as personal.

### WP-182: KuR data model with the object as hub (2026-11-24)
- Seed change (Q109): KuR ontology `0.2-entwurf`, KuR form `0.4`. New `fixtures/build/kur-relations.csv`: 50 own KuR relation
  properties, each with labels de/en and one CRM or CRMsci superproperty (`kur:ansprechperson`, `kur:hatArbeitsaufwand` without,
  as decided); domain and range are collected from the paths (`owl:unionOf` for several classes). Every hop between KuR classes,
  every reference to a page and every single-step CRM field uses one; names, identifiers, measurements and time spans stay CRM paths.
- The object is the default page and lists documentation records, condition assessments, interventions, examinations, monitorings,
  samplings, risk assessments and conservation concepts (event → object in the ontology, the lists walk the step back); production
  (`kur:Herstellung` ⊑ E12) and receipt (`kur:Eingang` ⊑ E8) are new sections of the object with dating, creator, technique,
  provenance and date of receipt; conservation conditions, handling recommendations and previous environmental conditions moved
  to the object. A sampling lists its samples, a sample its examinations (`build.py` allows a list under several parents).
  The `+objektbezug-*` fields are gone (generated back references); `fixtures/build/beispiel-datensatz.ttl` deleted.
- Example project rewritten for the new form (26 records, adds a microscope and the examination of the fibre sample); `docs/demo.md`
  starts from the object.

### WP-190: Test suite audit (2026-11-22)
- `make test-audit` (opt-in, not part of `make test`) collects coverage per test, code only tests reach (vulture, knip) and the
  slowest tests into `docs/audit/<yyyy-mm>-tests/raw/`; new dev dependencies `pytest-cov`, `vulture`, `knip`, `@vitest/coverage-v8`.
- Report `docs/audit/2026-11-tests/README.md`: about 160 tests or code paths that no longer earn their place; follow-up rows
  WP-195–201, questions Q157–Q160. The test pass is part of every seam audit (`docs/audit/README.md`).

### WP-185: Projects in organisations (UI) and the demo organisation (2026-11-22)
- New projects and imports ask "Belongs to" (personal or one of your organisations) when you belong to an organisation; everyone
  else sees the dialog unchanged.
- Project lists and the project header name the organisation, linked to its page.
- Taking elements from a data model you build on uses the server's addresses, also for an organisation's data model.
- `make demo` creates the invented organisation "Conservation workshop Exampletown (invented)" (`werkstatt`, no admin); the example
  project belongs to it, so its records live at `…/werkstatt/kur-example/<notation>`. The demo script adds yourself as its admin.

### WP-184: Organisation page and members (2026-11-22)
- `/o/<segment>` shows anyone an organisation's name, its entries in other registers (as links) and its public projects;
  technical addresses sit in "Technical details".
- Organisation admins add members by ORCID iD, change roles (Administrator, Member) and remove members on that page, with the
  same member list as projects; project members work unchanged.

### WP-102: Projects in an organisation's namespace (2026-11-22)
- Members create projects (and imports) in their organisation (`organisation`: segment); such projects live at
  `BASE_URI/<segment>/<slug>/`, also their version IRIs. Others get 403 `organisation.not_member`.
- Platform URIs with a segment parse to (segment, slug, local id); links and reuse resolve them only to that organisation's project.
- When an organisation project loses its last owner who is a member, the organisation admins become its owners.
- Projects name their organisation; an organisation's page lists its public projects; the record search has the group
  "In your organisations".

### WP-101: Organisations, verified by a site admin, with members (2026-11-22)
- `manage.py create_organisation --segment --name-de --name-en [--identifier IRI …] [--admin ORCID] [--verified-by username]`
  creates a verified organisation; run again with `--admin` on an existing segment, it adds that admin and changes nothing else.
- `GET /api/organisations`, `GET /api/organisations/{segment}` (public); `GET/POST /api/organisations/{segment}/members`,
  `PATCH/DELETE …/members/{orcid}` (organisation admins; the list also for members). Memberships carry `source` (`manual`).
- An organisation keeps at least one admin (`organisation.last_admin`); a project cannot take an organisation's segment as its
  slug (`project.slug_reserved`) and the command refuses a project slug.

### WP-189: Deprecate with a replacement, the same for every kind; slugs fixed at creation (2026-11-22)
- Deprecating with an internal `replaced_by` rewrites every `{ref}` to the old resource in the project's other active resources
  to the replacement (data and link rows, one transaction, `LinkInheritance`): narrower terms move under the replacement term,
  subclasses and domain/range lists follow a class, interventions follow an object (linked lists refreshed). `{uri}` links and
  other projects are untouched; a replacement must be an active resource of the project (`resource.replacement_unknown`).
- Records: `POST /api/projects/{slug}/records/{id}/deprecate` (editors and owners, body as the resources deprecate); "No longer in
  use…" in the record menu opens the shared deprecate dialog with the record picker; the notice names a replacement elsewhere.
- Project slugs are fixed at creation: `PATCH /projects/{slug}` with `slug` answers 422 `project.slug_fixed`; `ProjectUpdate`
  no longer documents `slug`.

### WP-188: Class forms are named by their class (2026-11-22)
- Removed: the class form `word` (schema, `PinnedClassForm`, SHACL `cfy:word`, designer field, `core/schemas/words.py`) and the codes
  `profile.word_missing|word_invalid|word_reserved|word_twice`; an older file's `cfy:word` is ignored on import.
- "New record" of a class form is `records/new?class=<class IRI>` (no parameter: the default class form); "+ add" in linked lists
  adds `link` and `to`. A class without a label in the data model is named by its IRI's local name.
- New records have an optional "Code" input under the technical details, sent as `notation` (empty: generated); a taken or
  invalid code is refused next to the input.
- Seeds: the KuR generator no longer writes `cfy:word` (the `wort` column is gone); the example names each entry's page by `class`.

### WP-186: Records are minted like every other resource (2026-11-20)
- A new record gets a 6-character notation like a concept (`NotationGenerator.claim`, shared with `ResourceService`), or the
  `notation` sent with `POST …/records` (taken: 409 `resource.exists`, invalid: `resource.notation_invalid`); it never changes.
  Record URIs are `namespace + notation`; record routes and API paths take the notation (`/p/<slug>/records/<notation>`).
- Removed: the class form's identifier field (schema, SHACL `cfy:identifierField`, designer setting), address following,
  `POST …/records/{id}/replace`, the address dialog and the codes `record.address_taken|address_released|address_unchanged|not_released`.
- A record without a name is shown as class label · notation · up to two key values; search matches name or notation.
- Another project's record resolves as a link target when the writer can read its project, released or not (D1); concepts and
  data model content keep Q82.
- Seeds: the KuR form no longer writes `cfy:identifierField`; the example links its records by `key`.

### WP-128: Ontology graph content (2026-11-17)
- "+ Value" on an own class in the graph (editors) opens the new-property form with "applies to" set to the class and text as
  value type; it waits while the class's edit form has unsaved changes.
- "Show entries no longer in use" above the class list, the graph and the property table (off by default, remembered per
  project): deprecated classes and properties are hidden with their edges and values; hiding ends the selection of a hidden class.
- "Show classes of the data models this builds on" in the graph (off by default, only where the ontology builds on one): taken
  classes reached only through "is a kind of" are left out; one that is the value or "applies to" of a relation stays as a muted node.
- "For every kind of thing" beside the graph lists the properties without "applies to"; each opens its detail.
- Split: `class-graph-flow.ts`, `graph-legend.tsx` out of the graph; `lib/ontology-relations.ts` out of the graph builder.

### WP-163: Record addresses (UI) (2026-11-17)
- Saving a changed identifier moves the record page to its new address (the history entry is replaced, the old address's
  cached record dropped, linked lists refreshed).
- A published record whose identifier changed asks: "Create a corrected record" replaces it and opens the new one; "Keep the
  old address" puts the saved identifier back into the form.
- A replaced record is read-only and says "Replaced by <name>" with a link; the record list hides replaced records unless
  "Show replaced records" is ticked, and marks them "Replaced". Glossary: "replaced" / „ersetzt".

### WP-141: Record addresses (API) (2026-11-17)
- A record in no release follows its identifier: saving "A2" moves `object/A1` to `object/A2` (the word stays the record's own);
  own records that link to it (nested parts, linked lists, same-as lists, `replaced_by`) are rewritten in the same transaction,
  other projects' links are detached as on delete. A taken address is refused; without an identifier the address stays.
- A released record keeps its address: 409 `record.address_released` (`address`, `wanted`), nothing saved. `POST
  …/records/{path}/replace` creates the corrected record, deprecates the old one with `replaced_by` and moves own links to it;
  other projects' links stay. Replaced records cannot be edited, are hidden from the record list (`status=active|deprecated|all`)
  and the search, keep their page, and export with `owl:deprecated` and `dcterms:isReplacedBy`. `RecordOut` gains `status` and
  `replaced_by`.
- Anonymous record searches get their own throttle (30/min per client, Q126).
- Linked lists and their "at least one" checks count only active records (Q129).

### WP-144: Ontology checks against CIDOC CRM (2026-11-17)
- An ontology that builds on CIDOC CRM shows hints (never blocks): a class that is not a kind of any CRM class, a property not
  based on any CRM property, and a property whose values are vocabulary terms but whose CRM property takes none (under `P45` →
  `E57_Material` is fine). CRM extensions count as CRM. Deprecated entries and reused copies get none.
- Hints appear on the entry in the class list, the property table and the detail panel, with a count ("3 hints about CIDOC CRM").
- `GET /api/projects/{slug}/ontology-checks` (`{active, items: [{local_id, code}]}`, ETag); `ReleaseChain.live(project, user)`.
- KuR keeps two deliberate hints (`ansprechperson`, `hatArbeitsaufwand`).

### WP-162: Same as and connections (UI) (2026-11-17)
- The record form and page end with "The same thing elsewhere": two repeatable pickers, "The same thing" and "Describes the same
  thing, not checked", over things of any class in readable projects or a web address; saved with the record (merge dialog on a
  concurrent change names the list). Viewers see the links: an entry in the app opens its page, else the address.
- Record pages and the panels of terms, classes and properties show a read-only "Connections" section: what other readable
  projects link to the entry, one group per relation in plain words ("The same thing · 2 records", "Used in 12 records"), five
  entries each, "Show all" for the rest; hidden when nothing links to it. Saving a record refetches all connections.
- `GET /api/records/search` with an empty `class` searches every class form (D2).

### WP-140: Same as and connections (API) (2026-11-17)
- Every record may hold `sameAs` and `seeAlso` (outside its form's fields, up to 50 each, `{ref}` or `{uri, label}`); they are
  stored as `owl:sameAs` / `rdfs:seeAlso` links and exported with the target's address only. A link to the record itself is refused.
- `GET /api/projects/{slug}/records/{path}/connections` and `GET /api/projects/{slug}/resources/item/connections?local_id=`:
  the entries of other readable projects that link to a record, term, class or property, grouped by relation (≤ 10 groups,
  ≤ 20 newest entries each, with totals); unreadable projects are never counted.

### WP-160: Picking things across projects (UI) (2026-11-17)
- *Pick existing* searches this project, then the user's other documentation projects, then public ones (three titled groups,
  each hit with project title and class); a pick from elsewhere stores `{uri, label}`, an own one `{ref}`.
- "Enter a web address" in the picker replaces the separate "Web address" kind; only http(s) addresses can be used.
- A thing from elsewhere shows the name it had when linked and links to its page (readable project) or to its address.

### WP-139: Picking things across projects (API) (2026-11-17)
- Records are named by the first single text field on a name property of the data model (`rdfs:label`, `skos:prefLabel`,
  CRM `P1 → E41 → P190`, their subproperties …), else by the first text field; an empty name shows the class label and up to
  two key values (date, term, linked parent), e.g. "Object · 2024-03-01 · Wood". Search by `q` also matches the identifier value.
- `GET /api/records/search?q=&class=&slug=`: hits of the class and its subclasses in this project, then in documentation
  projects the caller is a member of, then in public ones (≤ 50 projects and 20 hits per group); private projects of others are
  never searched.
- Entity references accept `{uri, label}` (label: language map, ≤ 500 characters per value); the label is kept as linked.
  Record schemas: `SCHEMA_VERSION` 7.

### Fix: hierarchy roots with parents in other projects (2026-11-16)
- `GraphService.project_tree` reports a parent only when it lies in the same project. Since links resolve to classes of
  connected projects, classes below a CIDOC CRM class had their CRM parent as tree parent and showed nowhere (KuR data model:
  no classes; CRM extensions: about half missing).

### WP-161: KuR form as class forms (2026-11-16)
- The seeded KuR form has twelve pages: Dokumentation (default); Objekt, Probe, Untersuchungsgerät, Person, Einrichtung are picked
  as existing records; Zustandserfassung, Untersuchung, Probennahme, Erhaltungsmaßnahme and Monitoring are linked lists of the
  Dokumentation, Eingriff one of the Erhaltungsmaßnahme (generated back references). Measurements, numbers, condition, damage,
  material use, work time and record creation/change stay parts. Object, sample, examination, intervention, condition assessment
  and documentation records are addressed by their identifier.
- KuR ontology: new classes `kur:Person` (⊑ `crm:E21_Person`) and `kur:Einrichtung` (⊑ `crm:E74_Group`) with a name field; person
  and organisation fields reference them. Untersuchungsgerät gets a name and a type field (`crm:P2_has_type`, web address or free
  text until Q118).
- `fixtures/build/build.py`: columns `mode`, `kennung`, `wort` in `kur-mapping.csv`; one root shape per page with word and
  identifier field, `cfy:defaultShape`, relation modes; byte-identical output across runs (Q114).
- The example project is one record per thing (21 records); `seed_example` reads `page` and resolves `{"ref": "#key"}`.
- Fix: a whole number in a decimal field is exported as a valid `xsd:decimal` (AUDIT-1; it was hidden while the parts were inline).
- Dev databases: `make db-reset && make demo`.

### WP-158: Class form settings in the designer (2026-11-16)
- Each page (class form) of the designer has "Settings of this page": naming word (the server's message shows at the input),
  identifier of new records (single text fields, identifying properties first; "None: a generated number") and default
  vocabularies per kind of term its term fields use (binding editor reused). Existing record addresses never change.
- A term field without own vocabularies uses its page's default for its term class, in the record form (`ui:bindings`) and the
  binding check (`effective_fields`); own bindings win. Term fields carry `target_class` (the term class): set by the designer
  from the candidate's range and read from / written as `sh:class` in SHACL (Q120: defaults are not in SHACL yet).
- Plain words (human, 2026-11-16): class forms are "pages" ("Seiten"), groups "chapters" ("Kapitel"), inline sections "parts"
  ("Teile"), in designer, record form, profile errors and glossary. Seeds: no change.

### WP-142: SHACL per class form (2026-11-16)
- A SHACL profile file holds several class forms: one `cfy:rootShape` each, `cfy:defaultShape` for the default (required with
  several). A property shape whose `sh:node` is another root shape is a relation with its mode (`cfy:nesting cfy:list` |
  `cfy:reference`, absent: pick existing); the import never walks into it. Linked lists are written on the parent's shape (Q116).
- New refusals `shacl.class_twice`, `shacl.list_without_back`, `shacl.default_missing` (`shacl.root_several` is gone); the report
  counts `class_forms` and `relations` per mode. A reference's step class equal to its target is dropped on import (lossless round trip).
- The SHACL record report sees mandatory linked lists (audit xfail removed): the single-record export adds the children's back
  references (typed), and links between root shapes are dropped from the validation shapes. Seeds: no change (WP-161).

### WP-136: Form designer from the ontology (2026-11-16)
- "Add field" lists the candidates grouped by the data model that states them: "From <data model>" open, "More from <built-on
  title>" per release and "Reverse relations" collapsed (search looks into all); a hint under built-on groups prefers own fields
  (ADR-0029 § 3). The "more general kinds" checkbox is gone (the dialog always asks with `inherited=true`, plus `reverse=true`).
- A relation asks which value class: a section per class that is not a term class, one term field (named by its term class); when
  only one way is left it is added at once, a term field opening its vocabulary settings. A reverse relation is saved as
  `{property, inverse: true}` and titled with its reverse name.
- New class forms ("Add a form part", the target of a linked list or "pick existing") first pick fields: the class's own properties
  of the data model are ticked, "Add n fields" adds the ticked ones in candidate order (none is fine). Ticked relations become a
  term field when a value class is a term class, else a section of the first value class.
- Split `add-field-dialog.tsx` (candidate list, relation step), `class-form-tabs.tsx` (add-class-form dialog). Seeds: no change.

### WP-137: Property candidates across built-on releases (2026-11-16)
- Ontology release snapshots record `imports` (`[{project, version}]`, sorted, D1). New `ReleaseChain`: a release and the releases
  it builds on, breadth-first with a visited set (cycles end), one query per level; releases of unreadable projects and missing
  versions are skipped without a hint.
- `GET …/profile/properties` reads the chain: a KuR class gets the CRM properties of its CRM superclasses (own-release ones first).
  Each candidate has `source` (`{project, version, title, own}`), `ranges` as `[{uri, label, term}]` (replaces `range`, `ranges`,
  `range_label`, D2; `term` from the `TERM_ROOTS` setting), `role` (`name`/`identifier`, `core/services/naming_properties.py`);
  `reverse=true` lists properties whose range holds the class, with `inverse` and `reverse_label`. About 10 ms for a CRM subclass.
- Designer: reads the first of `ranges` (no UI change). Q108 decided; Q119 (seed imports linked after the base release) opened.
- Seeds: no change. Dev databases need `make db-reset && make demo` (snapshots gain `imports`).

### WP-156: Linked lists on the record page, class forms in the designer (2026-11-16)
- Designer: "Parts of the form" lists the class forms (default first, plain class names without codes); "Add a form part" picks a
  class of the data model release (word from its label, `-2` … when taken); the save sends all class forms with the base revision;
  a refetch keeps the open class form.
- Field settings of a relation: "How is … entered?" — part of this record / linked list / pick existing. A linked list (top-level
  relations) adds the target's class form if missing and a *pick existing* field pointing back (D3) in the same save; leaving it
  removes that field; a section with fields inside keeps its mode. `withDefaultForm`/`defaultForm` replaced by `FormsDraft`.
- Backend: the UI schema lists the linked lists (`ui:lists`: key, title, obligation, target class, `back`); `SCHEMA_VERSION` 6.
  The frontend record-schema fixture also holds the generated Object/Intervention class forms (`things`).
- Record page: one section per linked list with its records by name (links to their pages) and "+ Add", which opens
  `records/new/<word>?link=<back>&to=<address>` with the back reference preset.
- Seeds: no change.

### WP-157: Every class form has a word (2026-11-16)
- Profiles: `word` is required (`profile.word_missing`) and may not be `new` (`profile.word_reserved`); creates and SHACL imports
  without a word derive it from the class label without code, else the class's local name, else `class`, suffixed `-2`, `-3` …
  while taken or reserved (`free_word`). Empty words (WP-148 D6) are gone; dev databases are reset, no migration.
- Record addresses are always `<word>/<id>`: `ADDRESS_PATTERN` requires the word, an id-only path answers 422; the reserved-id
  check (`schema`, `identifiers`) is gone, two segments never meet those routes.
- "New …" menu lists every class form except the default one.
- Seeds: `build.py` output unchanged (only blank-node order differs), the KuR profile and the example need no change.

### WP-135: Record pages per class, pick existing (2026-11-16)
- API (D14): the project detail's `pinned_profile.class_forms` lists the class forms of the pinned release, default first
  (`uri`, `word`, `label` = class label of the data model without a code such as `E22 `, else the word).
- Routes: `records/new` (default class form), `records/new/<word>` and `records/<word>/<id>`. Fix: the new-record routes read
  the router's catch-all `*` as an address since WP-148, so "New record" opened a lookup of `p/<slug>/records/new`.
- Records page: main action "New <default class>", the other class forms under "Other kinds", a "Kind" column.
- Record editor loads the schemas of the record's class (new: of the chosen class form); creates send `class`; drafts of new
  records are kept per class form (`new:<word>`).
- Reference fields start with a record search (`GET records?type=&q=`, names shown) and "New <class>" in a dialog that saves and
  picks the record; own ID and web address stay. `IssueBadges` and the records table moved to their own files.
- e2e: the "New record" link is matched as "New …".

### WP-155: Record links and linked lists (2026-11-16)
- Every record create, update and re-pin rewrites its `ResourceLink` rows, walking its class form (part-of parts included):
  `{ref}` → the record of this project (none → 422 `record.references`, items `record.reference_unknown`), `{uri}` →
  `LinkBuilder.resolve_uri`, term values → `target_uri` only (D8); `{identifier}` and free text have no row.
- `ResourceLink.inverse` (migration 0010): rows of inverse steps `^P` (D4).
- `GraphService.linked` (records of the same project linking back through a list field's back reference, oldest first) and
  `GraphService.targets`; single record reads and writes return `linked` per list key (`^P31_has_modified`: id, type, label).
- A `mandatory`/`recommended` linked list without records is a warning/info on the parent (`/<list key>`); a child create, update
  (old and new parent) and delete recomputes it in the same transaction, without touching the parent's data or `updated_at` (D7).
- Deleting a record that own records link to → 409 `record.referenced` (items `record.linked_from` with the name); other projects'
  links are detached.
- Tests: the Object + Intervention fixture moved to `core/testing/records.py` (`things` in `core/conftest.py`).

### WP-148: Records of every class form, with addresses (2026-11-16)
- Records of any class form of the pinned form: `POST records` takes `class` (default: the default class; unknown → 422
  `record.class_unknown`); each record is validated, labelled and exported with the class form of its type.
- Addresses `<word>/<id>`: id = identifier field value normalised to `A–Z a–z 0–9 . _ ~ -` (runs → `-`, no `..`, ≤ 200), else UUID4;
  empty word → id only; a taken address → 409 `record.address_taken`. Updates keep the address.
- API: record routes take the address as path (`records/object/INV-12-3`, also `…/export`, `…/shacl`; exports router registered
  first); `GET records/schema?class=` (ETag includes the class, schema version 5); `GET records?q=` matches address or name.
- Profiles: nesting `list` (linked list): needs a class form of its target with the back reference (`profile.list_target_missing`,
  `profile.list_back_reference_missing`); the parent stores nothing for it (no key, no missing warning until WP-155); a `reference`
  field may target a class without class form (D10–D13, Q115).
- Re-pin checks each record against the class form of its type; a record whose class has none does not fit (replaces Q57's
  "type follows the new default class"). Export: every record a typed node under its address; the SHACL report targets exactly
  the exported records (`sh:targetNode`), so referenced things are not validated as records.
- Frontend: generated client; record page route `records/*` (addresses contain `/`, full route change WP-135); export links keep `/`.

### WP-134: Profiles as class forms (2026-11-16)
- A profile holds `class_forms` (class, word, identifier field, fields, groups, vocabulary defaults) and a `default_class` instead of
  `root_class` + `fields` + `groups` (schema migration only; reset the dev DB: `make db-reset && make demo`). Rules with codes: one form
  per class, default class has a form, identifier field is a field of the form, word `[a-z0-9-]` ≤ 40, unique when set (D6).
- Start, import and derive give a class form without a word the class label as word (`E22 Human-Made Object` → `human-made-object`).
- Releases snapshot the class forms; the upgrade check covers every class form; records, record export and schemas use the default one.
- SHACL export writes one root shape per class form with `cfy:word`/`cfy:identifierField`; import refuses several (`shacl.root_several`,
  WP-142). API: `class_forms`/`default_class` in GET/PUT, `default_class` in the start body; import report key `default_class`.
- Frontend: generated client, `lib/class-forms.ts`; the designer edits the default class form (no new UI).

### Review: WP-149, WP-152 (2026-11-15)
- Both pass, no findings: the reformat commit is reproduced exactly by `make format` on its parent; the backend splits move code
  unchanged. Batch Formatting closed.

### WP-154: Frontend splits after the reformat (2026-11-15)
- Frontend files and components over the size limits are split, no visible change: graph layout (`nodeHeight`, `layoutGraph`) →
  `lib/graph-layout.ts`; the record editor's state → hook `useRecordEditor` (`hooks/use-record-editor.ts`), its menu →
  `records/record-menu.tsx`; the create-project draft → `lib/new-project.ts`, its fields → `projects/create-project-fields.tsx`;
  hooks `useStoredTheme`/`useAppliedTheme` (theme provider), `useDesignerCopy` (profile designer), `graphPermissions`/`useGraphSave`
  (class graph edits); sub-components `RelationStep` (add field), `BindingRoots` (binding editor), `DesignerSections`, `TypedValue`.
- `scripts/check_rules_allow.json` has no frontend entry left.

### WP-153: Resource editor context (2026-11-15)
- The resource editor's shared values (`slug`, field context, term classes, built-on data models) come from one React context
  (`EditorProvider`, `useEditor`, `FieldScope` for per-entry overrides) instead of props on every level; the side panel, the
  vocabulary cell and the header form provide it. No visible change.
- Split to the size limits: `ResourceBody` out of `resource-detail.tsx`; `FieldInput` into three field kinds; hooks
  `useRegistryForm`, `useShapeValue` (shared by the property and class forms) and `useCellEdit`; test helper `renderInEditor`.
  The WP-153 entries left `scripts/check_rules_allow.json`.

### WP-152: Backend splits after the reformat (2026-11-15)
- Files the WP-149 reformat pushed over 300 lines are split along existing seams, no behaviour change: profile API schemas →
  `core/schemas/profile_api.py`; reads, row locks and write guards of `ResourceService` → base class `ResourceGuards`
  (`services/resource_guards.py`); version/namespace/license readers of `RdfMapper` → mixin `HeaderReads`
  (`importers/mapping_header.py`); OWL domain/range lists → `ClassLists` (`importers/owl_lists.py`); SHACL field building →
  `ShaclFields` (`importers/shacl_fields.py`); `EditionImportService.run` delegates the subject check.
- The WP-152 entries left `scripts/check_rules_allow.json`.

### WP-149: Formatter in `make test` (2026-11-15)
- Prettier (`ts`/`tsx`) and `ruff format` (backend, `scripts/`, `fixtures/build/`; migrations excluded) at 120 characters;
  `make format` runs both, the backend and frontend test scripts fail on unformatted code.
- Whole tree reformatted in one formatter-only commit, listed in `.git-blame-ignore-revs` (`make setup` sets `blame.ignoreRevsFile`),
  plus the regenerated API client.
- `check_rules_allow.json` gains a `files` key; the 20 limits the reformat exceeded are allow-listed with WP-152, WP-153 or WP-154.

### Review follow-up: WP-150, WP-151 (2026-11-15)
- Both pass. Fixes (WP-150): `deprecate` and `delete` lock the project row first, as `update` now does (no deadlock with a pair
  update); API test of the follow; the form's "also changes the reverse property" note only for a property of this project.
- Left open: Q113 (pairing in the same save as a list change rewrites the picked property; edge dialog note for a reused reverse).

### WP-150: Inverse pairs follow each other (2026-11-15)
- Editing "applies to"/"value" of a property swaps the change into its reverse property in the same request (same project, never
  reused or outside elements; project row locked first). A relation that becomes a value leaves its pair; a value refuses a reverse
  name (`resource.value_inverse`) and a class of the data model as value (`resource.value_class_range`) (Q111, Q112).
- Class graph: removing a pair edge says the reverse name changes too; the edit form notes it under "Reverse name", and choosing a
  plain value warns that the pairing ends ("Reverse name" is not offered for values). de + en.
- Split: the batch hierarchy cycle check is `HierarchyCycles` (`resources.py` under 300 lines).

### WP-151: No guessed import versions (2026-11-15)
- `owl:imports` of a version that is not here stays unresolved; the importer no longer takes the parent IRI as "another version"
  (Q110). `link_imports(…, instead)` takes stand-ins; `seed_cidoc` names CRM 7.1.3 for 7.1.2 and CRMsci 3.2 for 2.0.

### Review Foundation: WP-120, WP-132, WP-133, WP-146 (2026-11-15)
- All four pass. Fix (WP-120): `--license` of the seed commands is validated as a web address before anything is imported.
- Left open: Q110 (other-version resolution of import IRIs), Q111 (value/relation switch keeps relation-only data), Q112
  (inverse-pair edge removal in the class graph).

### WP-147: Shared test fixtures (2026-11-15)
- Backend: fixtures used by several test modules (`ontology`, `setup`, `voc`, `vocab`) live in `core/conftest.py`; shared test
  data and helpers in `core/testing/` (`profiles`, `records`, `vocabularies`, `locks`; `core/testing.py` became its `__init__`).
  No test module imports from another one; same 1625 tests.
- Frontend: tests mock the generated client with `vi.mock("@/api/app/sdk.gen")` (automock: every function a `vi.fn()`)
  instead of 36 hand-written lists; same 553 tests.

### WP-084: Automatic rule checks (2026-11-15)
- `make test` starts with `scripts/check_rules.py`: file, function and component size limits (components 120 lines, 50 of
  them logic), raw SQL only in `GraphService` and the pg_trgm
  helpers, published-standard seeds (thesaurus, CIDOC CRM) unchanged since the commit that added them, every runtime
  dependency imported. Exceptions in `scripts/check_rules_allow.json`, each with a reason; its tests in `scripts/tests/` run with the backend.
- `core/tests_permissions_sweep.py`: every `{slug}` operation of the OpenAPI schema with a minimal valid request: hidden from
  strangers when private, no anonymous or viewer writes, public reads open; writes without slug need a login.
- Removed the unused `pyoxigraph` dependency.
- Seed rule (Q109): only published standards are frozen; the KuR ontology and profile are regenerated by `build.py` and the
  example project follows the app.

### WP-127: Ontology graph look (2026-11-15)
- Class nodes are rounded rectangles; long names wrap to two lines (hyphenated where the language allows) before they are cut;
  foreign classes stay muted and dashed, deprecated ones struck through with a dashed border.
- The drawing board is one plain colour (the page background), no dot pattern; edge labels sit on a card-coloured plate with
  padding and a border.
- "Is a kind of" is a solid line with a closed arrow, a relation a dashed line with an open arrow; the legend shows both.
- `layoutGraph`: wider nodes (220), heights for two label lines (`labelLines`), more space between nodes and ranks; tests for
  wrapping, heights and non-overlapping boxes.
- No new UI text.

### WP-124: Value types in plain words (2026-11-15)
- "New property" asks "What is entered here?": text, whole number, decimal number, date, yes/no, web address (datatype property
  with the XSD range), a term from a vocabulary (a term class, "any term" = `crm:E55_Type` when the model builds on CIDOC CRM,
  else `skos:Concept`, or a new kind of term created on the spot) or another thing (classes, several allowed; none = every kind of
  thing). It replaces the raw type switch and the range input; an imported range outside the list stays "something else".
- Editing changes the value type, also between value and relation, through WP-146's `type`; a published property answers
  `resource.type_released` and the form offers "Replace by a new property" (new property from the entered values, the old one
  deprecated with it as replacement).
- Class panel: "Add property" (applies to the class); class form checkbox "Its entries are terms from a vocabulary"; detail
  "Entries: terms from a vocabulary". Property detail and table show the value in plain words; OWL type and range address only
  under technical details.
- `PropertyCandidates.VALUE_KIND_BY_RANGE` names `xsd:boolean` (text, checkbox allowed); test per offered range.
- i18n de + en, glossary rows; Q108 (term classes across built-on ontologies).

### WP-146: Changing a property between value and relation (2026-11-15)
- `PUT /api/projects/{slug}/resources/item` takes an optional `type`: a property that is in no release of the project switches
  between `owl:DatatypeProperty` and `owl:ObjectProperty` together with its new range; links are rebuilt. A released property
  answers 409 `resource.type_released`, every other type change 409 `resource.type_fixed` (de + en texts). Generated client updated.

### WP-120: CIDOC CRM and its extensions as shipped ontologies (2026-11-15)
- `manage.py seed_cidoc`: CIDOC CRM 7.1.3, CRMinf 1.2.1, CRMsci 3.2, CRMdig 5.0, CRMarchaeo 2.1.1, CRMtex 2.0 (CC BY 4.0) and CPM
  from `fixtures/seeds/cidoc/` as public frozen ontologies (slugs `cidoc-crm`, `crminf`, `crmsci`, `crmdig`, `crmarchaeo`, `crmtex`,
  `cpm`); a second pass links imports whose target came later (`OntologyImportService.link_imports`). `seed_demo` runs it first,
  so the KuR data model imports the CRM release. Seed commands take `--license` for files that state none.
- OWL import fallbacks (ADR-0029 § 1) for every upload: title from the short name; version from `owl:versionIRI` when
  `owl:versionInfo` is prose (kept as header `versionInfo`, shown under technical details; report `version_source`); overlong
  comments/definitions shortened at a paragraph end (`shortened_texts`); an import of a version that is not here resolves to the
  latest release of that ontology (`other_version`, a note in the import summary).
- i18n de + en; `docs/import-formats.md § OWL ontology`, `docs/install.md § 4`.

### WP-133: Inverse and equivalent elements (2026-11-15)
- `OwlProperty.inverseOf` (one reference), `OwlProperty.equivalentProperty` and `OwlClass.equivalentClass` (lists); `LinkBuilder`
  writes their link rows like `subPropertyOf`, so a property named as inverse or equivalent cannot be deleted (`resource.referenced`).
- OWL import keeps `owl:inverseOf`, `owl:equivalentClass`, `owl:equivalentProperty` between named elements (no longer ignored axioms);
  blank-node objects stay ignored; several inverses (`owl.inverse_several`) or an inverse that is not a property
  (`owl.inverse_not_property`) are refused.
- `GraphService.inverse_of`: own `inverseOf`, else the property of the same project whose `inverseOf` points here;
  `GET …/resources/item` returns it as `inverse`.
- Property detail and edit form: "Reverse name" (stated on the other property: shown read-only); the edit form creates the reverse
  property with swapped "applies to"/"value" in one create request, the edited property is not written (D1). "Same as" lists for
  classes and properties; built-on search for them.
- Class graph: one edge per inverse pair, labelled "forward / reverse" (D2).
- Glossary rows, `docs/import-formats.md § OWL ontology`, i18n de + en.

### WP-132: "Applies to" and "value" as lists of classes (2026-11-15)
- `OwlProperty.domain`/`range` are lists of references with union meaning (ADR-0029 § 5), at most 50 classes (`MAX_UNION`);
  a single reference is refused. No migration: dev databases are reset after the batch (D1).
- OWL import: a domain or range that is exactly `[ owl:unionOf (A B …) ]` of named classes becomes the list; a plain class a one-entry
  list. Nested or other class expressions stay ignored axioms; several statements stay refused (`import.value_twice`); a longer union
  is refused (`owl.union_too_long`). Report: `union_domains`, `union_ranges`.
- `PropertyCandidates`: a property fits when the class (or, inherited, a superclass) is in its domain list (best rank wins);
  `…/candidates` returns `range` (first class) and new `ranges` (all, D2). Record export types free text by the first range class.
- Class graph: an edge per domain/range pair; "Add to an existing relation…" in the connect menu adds both classes to one of the
  user's relations; removing an edge drops the class of the side that lists several, and asks which end when both do (D3).
  New relations from the graph start with one-entry lists. i18n de + en (`ontology.graph.related`, `…connect.existing*`,
  `…edge.confirmEnd`, `…edge.removeDomain`, `…edge.removeRange`).
- `docs/import-formats.md § OWL ontology`: union rule.

### WP-123: Concept table: editing in the cell (2026-11-13)
- Editors change a concept in the table cell (`components/vocabulary/editable-cell.tsx`): a language text (in the column's language)
  or a plain value is typed in the cell (Enter saves, Esc cancels); references (Broader term) and lists (Other names) open a popover
  with the edit form's inputs (`FieldInput`). One cell at a time; the whole entry is saved with the `updated_at` it was read at.
- A stale save (409) opens the conflict dialog and fetches the table again; a save refreshes table pages, tree and detail panel.
  A row that leaves the filter by the save stays until the page is fetched again.
- Only where the detail panel offers "Edit" (`mayEditResource`): not for viewers, fixed projects or kept copies; derived columns
  (Narrower terms), the code and the status stay read-only. Cell helpers (`cellClass`, `editableField`, `isInline`) in `lib/table-view.ts`.
- Reference search hits show the code next to the label (all reference inputs).
- i18n de + en (`resources.table.editCell`, `resources.table.conflictDescription`).

### WP-032: Concept table: columns, sorting, filters, view kept (2026-11-13)
- Column picker ("Columns"): every stored concept property of the registry plus "Narrower terms" and status, grouped by registry
  group (plain group names, unknown groups show their name), with a search; a new registry property appears without frontend changes.
- Header menus: Sort A–Z / Z–A, "Show only empty", hide — only what WP-117 supports (derived columns: hide only; the code sorts as `code`).
- Toolbar: status, branch (label search in the tree → `under`), compare language (a second column for every language text, the term included).
- The view is kept per project in this browser only (`lib/table-view.ts`, key `conserfairy:table:<slug>`, versioned; older or broken
  shapes and blocked storage fall back to the defaults). `useResourcePage` passes `sort`/`lang`/`missing`/`status`/`under`.
- i18n de + en (`resources.table.*`).

### WP-117: Sort and filter the resource list (API) (2026-11-13)
- `GET /api/projects/{slug}/resources` takes `sort` (`code` or a stored registry property of `type`, `-` descending; language maps
  by `lang`, else any language; empty values last; `local_id` breaks ties), `lang`, `missing` (absent or empty), `status`, `under`
  (all entries below one, via `GraphService.descendant_ids`, capped at 50 levels). Property names come only from the registry;
  unknown ones answer 422 `resource.unknown_property` (`resource.no_hierarchy`, `resource.unknown_type`; de/en texts).
- `q` matches the type's label property (`label` for classes and properties, `prefLabel` without a type; trigram expression of WP-018)
  or the start of the code (Q89 decided).
- Review fix: `GraphService` descendants CTE uses `UNION`, so a polyhierarchy no longer multiplies the paths (`under` on public projects).
- Filter building moved to `services/resource_query.py` (`ResourceQuery`); the list pages in SQL and describes only the page
  (before: every row of the project). `GET …/resources/tree` errors now carry `resource.no_hierarchy`. Regenerated API client.

### WP-119: Build on another ontology in the app (UI) (2026-11-13)
- Create dialog (data model): "Start empty" or "Build on an existing data model" with data model and version (newest preselected);
  sends `builds_on`. The data model/version selects are shared with the form base field (`ReleasePicker`, `useReleaseChoice`).
- Classes and Properties tabs of a reusing data model: "Builds on CIDOC CRM 7.1.3" list; editors get "Take from …" (search,
  multi-select, take) and "Add another data model". Release elements come from the release snapshot (`hooks/use-reuse.ts`).
- Find before create (D2): "New class" / "New property" first search the built-on releases; "Create my own" follows a search. The
  parent, domain and range fields list built-on hits too; picking one takes it in before it is used.
- Taken copies: only "Remove from this data model…"; a refusal lists the own entries that still use the copy.
- i18n de + en (`buildsOn.*`, `create.start*`); glossary row for taken elements.

### WP-053: Build on another ontology in the app (API) (2026-11-13)
- `OntologyReuseService`: an ontology with `origin=reused` builds on one release per imported project (`Project.imports`) and takes
  chosen classes and properties of it as read-only copies (local id = full URI); a class brings its superclasses inside that release
  (D3); references point to copies in the project (`{ref}`), else to the release's URIs (`{uri}`). Removing a copy is refused while
  resources of the project point to it (`resource.referenced`, D4), removing an import while its copies remain (`reuse.import_in_use`).
  All writes lock the project row first (ADR-0024 A4).
- `POST /api/projects` accepts `builds_on: [{project, version}]` for ontologies (others: 422 `project.builds_on_kind`).
- New endpoints (editor+): `POST/DELETE /api/projects/{slug}/imports[/{project}]`, `POST …/imports/{project}/elements` (≤ 200 URIs),
  `DELETE …/imports/{project}/elements?uri=`. An unreadable imported project answers the same 404 as a missing one. Codes `reuse.*`
  with de/en texts; regenerated API client.

### WP-118: Connect classes in the ontology graph (2026-11-13)
- Graph view of an editable ontology: editors drag (or click) from an own class to any class, also one outside the project with a
  known web address, and choose "A is a kind of B" (adds B to `subClassOf`; a cycle is refused in the browser, the server's
  `resource.cycle` stays translated) or "New relation from A to B" (the object-property form opens with domain and range filled in).
- Clicking an edge: "Open relation"; "Remove…" with a confirmation (D2) on edges held by own classes ("is a kind of") or properties
  (drops the relation's domain and range). Viewers, fixed projects, imported classes of reused projects and the class with unsaved
  edits start no connection and remove nothing.
- `useChangeResource` (reads the entry, saves with its `updated_at`, refetches on 409) now also backs `useMoveResource`;
  `movedData` takes outside classes (`external`); `NewItem.values` prefills a new entry's form (not kept in the URL).

### WP-054: Ontology graph view, read-only (2026-11-13)
- Classes tab: "List | Graph" switch, remembered per project (`view-preference.ts` now keys per view kind; concepts keep their key;
  shared `ViewSwitch` + `useView`). The graph starts at the selected class, else at the roots; clicking a node opens the detail panel.
- `lib/ontology-graph.ts` (`OntologyGraphBuilder`, `layoutGraph`): parents, children and object-property relations (domain → range)
  of the focus classes; "Show more" adds a node's neighbourhood; at most 150 nodes (D2); targets outside the project are muted, not
  selectable; datatype properties are listed inside the class node. Reads only the class tree and property-list caches.
- New dependencies (D1): `@xyflow/react` (React Flow 12) and `@dagrejs/dagre` (layout), both MIT; loaded as a lazy chunk
  (238 kB, gzip 78 kB), main bundle +2 kB. React Flow themed through CSS variables; legend and zoom labels in de + en.

### WP-033: Move entries in the tree (2026-11-13)
- Editors move a term or class to another parent by drag and drop in the tree (native drag events, D1) or by "Move to…" in the
  entry menu (keyboard and touch). A move reads the current entry and saves it with its `updated_at` (ADR-0024); no API change.
- `lib/move.ts` (`movedData`): `broader` is replaced; a drag swaps only the `subClassOf` parent it came from, "Move to…" replaces all
  parents in the project (D2); external parents stay (Q94). `lib/tree.ts`: `parentsOf`, `descendantsOf`, `searchTree`.
- Self, descendants and the origin parent are not offered as drop targets; a server cycle is shown translated; a 409 opens the
  conflict dialog and refetches the tree. An entry with unsaved edits is not draggable. Notice "Moved X under Y" (D3), de + en.

### WP-116: The ontology property table shows every property (2026-11-13)
- `useAllResources` (`hooks/use-resources.ts`): pages of 500 (`MAX_PAGE`) until the response `count` is reached; one request per
  kind below the cap. `PropertyTable` uses it for both property kinds and shows the total ("{{count}} properties", de + en; Q86, D1).

### WP-112: Start a new form (2026-11-13)
- `POST /api/projects/{slug}/profile` (editors; profile projects without a form): `{ontology, version, root_class}`; the data model
  must be readable (private ones of others: 404) and the class one of its release (`profile.root_class_unknown`); a second start
  answers 409 `profile.exists`, other kinds 422 `profile.not_profile`. `ProfileService.start` locks the project row.
- `GET /api/projects/{slug}/releases/{version}/classes` (readers): classes of a release with label and definition (D1,
  `PropertyCandidates.classes`/`is_class`). `GET …/profile` answers 404 `profile.missing` for a profile project without a form.
- Publishing a version of a form without fields is refused (409 `profile.empty`, D3).
- Frontend: `FormBaseField` (published data models, newest version preselected, "What do you document?" with search and
  definitions) and `LicenseField` (CC BY 4.0 default, CC BY-SA 4.0, CC0 1.0, other web address; D2) in the create dialog for
  "Define a form", which then opens `/p/<slug>/form`; the designer shows `StartForm` for a form not started yet; an empty form
  offers "Add field". `errorCode` in `lib/api-errors.ts`. i18n de + en.

### WP-094: "Add field" in the form designer (2026-11-13)
- `PropertyCandidates` (`core/services/property_candidates.py`): properties of the profile's data model release whose domain is a
  class; `inherited` adds superclasses inside the release (nearest first) and properties without a domain (D3); deprecated ones are
  left out; suggested value kind and datatype by range (D2). `ReleaseService.namespace`/`uri_in` factored out of `resources_by_uri`.
- `GET /api/projects/{slug}/profile/properties?class=&inherited=` (readers of the profile; the data model must be readable too, else
  404; `class` must be an http(s) IRI, else 422; unknown class → empty list).
- Frontend: `ProfileDraft.addField`/`uses`/`pathFor`, `topLevelByGroup(withEmpty)`; `AddFieldDialog` per top-level section and per
  nested section (search, definitions, "more general kinds" toggle, used fields marked); a relation becomes a section with its own
  fields or a vocabulary term field (opens its settings). Editors see empty sections; a new section opens at its "Add field".

### WP-040: "About this vocabulary" and the data model header become editable (2026-11-13)
- `ConceptSchemeService` generalised into `ProjectHeaderService` (`core/services/headers.py`; `SCHEME`/`ONTOLOGY` kinds: model and
  codes per kind, same column mapping; importers use it). New `GET`/`PUT /api/projects/{slug}/header` for ontology projects
  (owners, `can_manage`); vocabulary, profile and documentation projects answer 404 `header.not_ontology`.
- Both header endpoints now read and write `{revision, data}` (D2): a stale `revision` → 409 `header.stale` with `current`; the PUT
  locks the project row. Frozen projects → 409 `project.frozen`.
- Frontend: the generic part of the WP-114 form moved to `components/resources/edit/registry-form.tsx` (`RegistryForm`, used by
  `ResourceForm` and the header). `components/project/header-panel.tsx` (was `vocabulary/scheme-panel.tsx`) gets "Edit description"
  for owners of non-frozen projects; ontology projects get the tab "About this data model" (`/p/:slug/header`). A save refetches
  the project header and lists. Hooks `hooks/use-project-header.ts`. Texts de + en.

### WP-115: Deprecate and delete in the detail view (2026-11-13)
- Editors get a ⋯ menu in the detail panel (`components/resources/resource-menu.tsx`): "No longer in use…" (dialog with an
  optional replacement, the WP-114 reference input; sends the `updated_at` read, 409 → conflict dialog, "Reload" takes the newer
  base) and "Delete…" (always offered, D1; the server refuses published entries with the translated `resource.released`).
- A delete refused by `resource.referenced` lists the referring entries of this project by label; a click opens one.
- Hooks `useDeprecateResource`/`useDeleteResource`: trees, table pages and entries refetched; a deleted entry's panel closes
  without refetching it. Viewers, frozen projects and foreign elements get no menu. Texts de + en.

### WP-114: Edit form in the detail view (2026-11-13)
- Editors and owners create and edit terms, classes and properties in the detail panel; one form generated from the property registry
  (`lib/resource-form.ts`: stored, non-derived properties; the code stays server-minted and is not an input). Inputs per kind in
  `components/resources/edit/` (language texts in the project's languages, text and address lists, agents, references: search in
  this project's entries or a web address, D3). "New term/class/property" in the tab toolbar, "New child here" in the panel
  (parent prefilled); `?new=<type>&parent=<id>` in the URL (`useSelectedItem`).
- Saves send the `updated_at` read (ADR-0024); 409 → shared `components/conflict-dialog.tsx` (moved from `profile-editor/`);
  a newer version replaces a clean form with a notice, a changed one keeps its base. Cycle errors show at the parent field.
  Unsaved-changes guard also covers query-string changes (`useUnsavedChangesGuard(dirty, { search: true })`).
- D1: plain field labels `resources.properties.*` (de + en) in form and read view (`usePropertyLabel`); names and IRIs under
  "Technical details". `LangInputs` takes `languages` (default de/en); language names via `languageName` (`lib/lang.ts`).
- Read-only: viewers/contributors, frozen projects, foreign elements of reused projects get no edit/new buttons. Writes invalidate
  trees, table pages and entries of the project.

### WP-111: Resource writes carry their base version (2026-11-13)
- `PUT …/resources/item` and `POST …/resources/item/deprecate` require `updated_at` (the value the client read, ADR-0024 D2);
  `ResourceService.update`/`deprecate` lock the row and refuse a newer one with 409 `resource.stale` + `current` (`ResourceOut`)
  before any write, links included. Delete keeps no base. Error text de + en.
- `BaseVersion` (`services/versions.py`): one millisecond comparison for records and resources.
- Q82: `LinkBuilder` resolves another project's platform URI only within that project's latest release; unreleased stays an
  unresolved URI (no hint that it exists). The defining project and its imports link as before.
- Q81: `InternalAdapter.roots` treats a released concept whose parents are all unreleased as a root (`GraphService.roots(parents=)`);
  `has_children` counts released children only. `ReleaseService.latest_local_ids` replaces `released_local_ids`.

### WP-108: Privacy page and data minimisation (2026-11-13)
- ORCID login (Q6 P3): `OrcidSocialAccountAdapter` keeps only `orcid-identifier` and `person.name` of the ORCID record in
  `SocialAccount.extra_data` (signup and every later login); migration `users/0002_trim_orcid_extra_data` trims existing rows
  (reverse: no-op). Name sync and `get_profile_url` unchanged.
- Privacy notice (Q6 P2, P6): `/privacy`, public, from `src/themes/<theme>/privacy.{de,en}.json` (paragraphs, lists, links,
  placeholders; mapped to elements, no HTML; links only http(s)/mailto via `safeLinkUrl`). Draft note until `approvedOn` is set.
  Draft text for `nfdi4objects` with placeholders for legal basis and contacts; log retention "at most 14 days" (Q84).
- Footer privacy link goes to `/privacy` when the theme has a text, else `credits.privacy`; sign-in menu and sign-in error page show
  "Sign-in with ORCID — privacy notice". `AppFooter` takes `current` (theme) instead of `publishers`/`credits`.
- `docs/install.md § 6`: where the text lives; a new instance needs its own approved text.

### WP-113: Error codes, part 2 — remaining services and the version hint (2026-11-13)
- Coded (ADR-0027): `ProjectService`, `MembershipService`, `UserDirectory`, `ReleaseService`, `ProfileService`, `RecordService`,
  `RecordValidator`, `RecordExportService`, vocabulary sources, `NotationGenerator`, the edition writer; new areas `release`,
  `member`, `profile`, `record`, `source`; texts de + en. Validators in `schemas/projects.py` (slug, namespace, platform URI) and
  `schemas/profiles.py` raise `CodedValueError`. 409 bodies with `current`/`report` keep their keys.
- Version errors (`release.version_invalid`, `release.version_exists`) carry `field: "version"` and `version`; slug conflicts
  carry `project.slug_taken` with `slug`. Listed items: missing data model parts, records that do not fit, notation rule.
- `core/tests_error_codes_services.py`: no `raise` of a service error in `core/services/` without `code=` (AST check), one
  parametrised code test per service and validator.
- Publish dialog: format hint ("For example 1.0 …"), next number suggested from the latest version, client check with
  `lib/versions.ts` (`VERSION_PATTERN` compared with the OpenAPI schema by its test), refused versions shown at the field.
- Not coded: `LinkBuilder` reference texts (`links.py`, security path) → Q85.

### WP-080: Server limits (2026-11-13)
- Uploads: `UPLOAD_MAX_BYTES` default 10 MB (was 50), nginx `client_max_body_size` 12m, Apache `LimitRequestBody` 12 MB
  (`docs/install.md`), Gunicorn `--timeout 60`. A larger file → 413 `import.too_large` with `max_mb`; the import and edition
  dialogs refuse it before uploading with the same sentence (`frontend/src/lib/limits.ts`, kept equal by `core/tests_limits.py`).
- Throttles (`core/api/throttles.py`): imports 30/hour per user (dry runs and editions included); exports and SHACL reports
  30/min per address for anonymous visitors (one bucket for all five endpoints; signed-in users not throttled). 429 in the
  service-error shape: `throttle.too_many` with `minutes`, `Retry-After` header; texts de + en.
- Client identity: `NINJA_NUM_PROXIES` from env (default 0, production 2 in `.env.production.example`), never unset.
- Cache: `CACHES` from `CACHE_URL` (default database cache `django_cache`); `createcachetable` in the entrypoint, `dev.sh`,
  `setup.sh`, `make e2e` and the test setup (`backend/conftest.py`).
- Project-wide SHACL report and record export cached 10 min (`RecordExportService.cached`), key = project, slug, revision,
  pinned release, `updated_at` (header metadata such as the license), project URI, format; built only after the permission check.
- `NINJA_PAGINATION_MAX_LIMIT = 500`: a larger `limit` is refused with 422 (ninja's validation, `maximum: 500` in OpenAPI);
  the ontology property table asks for 500 instead of 1000.

### WP-078: Error codes, part 1 — imports and resource validation (2026-11-13)
- ADR-0027: service errors carry a dotted `code` and JSON-safe `params`; the body only grows (`code`, `params`,
  `items: [{code, params, text}]`), `detail`/`errors`/`field` stay. `ErrorItem`, `ServiceError(code=, params=)`, `CodedValueError`
  (a pydantic custom error, so codes also reach ninja's request validation as `type` + `ctx`).
- Coded: RDF reader, SKOS/OWL/SHACL mappers, import services (vocabulary, ontology, profile, edition), `ResourceService`,
  `ConceptSchemeService`, and the validators in `schemas/fields.py`, `skos.py`, `refs.py` (incl. WP-077's `clean_text`).
- UI: `toProblem` translates codes (`errors.<code>`, de + en; language maps and language tags in params shown in the UI language);
  `ProblemAlert` keeps the English server text in "Technical details"; errors without a code look as before.
- Import dialogs (W-4): file chooser offers only the formats of the kind, one sentence on what such a file is and who makes it,
  a note on term lists (CSV later); license "unknown" shown as "no license found" (W-3).
- Test: every code raised in `core/` has a text in both language files (`core/tests_error_codes.py`).

### WP-077: Importer hardening (2026-11-13)
- Hostile files end in a readable 422 instead of HTTP 500: deeply nested JSON-LD (AUDIT-9) and `sh:in` lists whose `rdf:rest`
  loops back (AUDIT-10, error in the import report).
- A profile's root class is always an IRI: the SHACL mapper requires a `sh:targetClass` IRI, `ProfileService.create` validates
  `root_class` as an http(s) IRI (AUDIT-11).
- `clean_text` (every `SafeText`/`ShortText` field) rejects invisible format characters (Unicode `Cf`: direction controls,
  zero-width space, BOM, ...) except ZWNJ, ZWJ and the soft hyphen (S-12, D1). Stored rows are not re-checked (D2).

### Workflow: full test suite once per batch (2026-11-13)
- Packages of a batch run targeted tests (changed modules and their readers, ruff, typecheck, lint); `make test` runs once at batch end.
- A passing `make test` on a clean tree marks the commit; `make tested` (`scripts/tested.sh`) and the pre-push hook skip the suite
  when the code is unchanged since (docs-only commits allowed). Reviews use `make tested` instead of a second run.

### WP-083: Workflow rules from audit 2026-11, roadmap cleanup (2026-11-13)
- The audit's workflow proposal applies: packages S or M only, a "Seams" section in the template, fresh context per package, narrow
  test runs, open review notes become rows, a seam audit every third batch, tier `review` by path (`scripts/wp_status.py`).
- `make next` also checks the batch queue (roadmap § Order of the next batches), open questions waiting only for finished packages,
  and the length of `docs/STATUS.md`; it reads finished package files from `docs/archive/work-packages/`.
- Roadmap holds open rows only; finished rows in `docs/archive/roadmap-2026-11.md`, backlog ideas and Q60–Q73 in `docs/backlog.md`,
  spikes in `docs/archive/spikes/`.

### WP-098: A newer edition of an imported file becomes a new version (2026-11-12)
- Owners of a vocabulary or ontology imported as read-only upload its newer edition on the versions tab. A check shows how many
  entries are new, changed, no longer included, included again or unchanged; adding it creates a new version of the same project.
  Entries no longer in the file are kept and marked as outdated; earlier versions stay as they were.
- `POST /api/projects/{slug}/import/edition` (owner, frozen projects only; `version` required when the file states none; `dry_run`).
  Same reader and mapper as the import; `EditionWriter` (`services/editions.py`) applies the diff, `EditionImportService`
  (`services/importers/edition.py`) updates title, description, license and metadata from the file and appends a provenance entry.
- `ResourceService.clean_batch` holds the batch validation shared by imports and editions.

### WP-099: A form moves to a newer version of its data model (2026-11-12)
- The form designer says when a newer version of the data model is available. "Check form" lists what the newer version no longer
  has (by class and field names; this blocks) and what it marks as outdated (this only warns); then the form can move to it. Form
  versions published before keep naming the old data model version.
- `PUT /api/projects/{slug}/profile/ontology` (`version`, `revision`, `dry_run`; editors and above); `UpgradeCheck`
  (`services/upgrades.py`) compares by resource URI.
- Q80 fixed: a profile import compares its paths with the ontology release by URI (`ReleaseService.resources_by_uri`), so the
  properties of a conserFAIRy ontology are no longer listed as outside it.

### WP-100: Check records before moving to a newer form version (2026-11-12)
- "Change form version" first checks every record: how many fit, which ones hold fields the new version no longer has (named by
  their current field labels), and which new required fields will mark records as incomplete. Switching is possible only when every
  record fits; nothing changes before that.
- `PUT /api/projects/{slug}/profile/pin` takes `dry_run` and returns the report (`RecordFit`, `services/record_fit.py`); a refused
  pin carries the same report.

### WP-106: Release images and the production stack (2026-11-12)
- A version tag (`v0.1.0`) runs the tests and then publishes the backend and web images to ghcr.io; a manual run builds them
  without publishing. The web image is the LEIZA/NFDI4Objects instance under `/conserfairy`.
- `docker-compose.prod.yml` and `.env.production.example` run the released images on a server without source code; the app listens
  on `127.0.0.1:8080` only, behind the host's Apache. `docs/install.md § Production` covers setup, Apache, ORCID, updates and backups.
- The backend image contains the seeds and the invented example, so `seed_demo` works without a fixtures mount.
- The NFDI4Objects and LEIZA logos are now part of the repository.

### WP-107: Make a site admin by ORCID iD (2026-11-12)
- `manage.py make_site_admin <ORCID iD>` makes the account of someone who signed in once with ORCID a site admin; `--revoke`
  takes it back, but never from the last site admin. `docs/install.md § 5` lists the commands for dev, stack and production.

### WP-105: The app under a path prefix (2026-11-12)
- `URL_PREFIX=/conserfairy` runs the whole app under that path (app, API, sign-in with the ORCID callback, Django admin, static
  files); nothing answers outside it, and `/conserfairy` redirects to `/conserfairy/`. Empty (the default) keeps the app at `/`.
- The session and CSRF cookies are now called `conserfairy_sessionid` and `conserfairy_csrftoken` and are limited to the app's
  path, so other apps on the same host cannot read or shadow them. Existing sign-ins end once; sign in again.
- The stack forwards the port in the host name, so the ORCID redirect URI of a local stack (`localhost:8080`) matches the
  registered one.

### WP-081: Deployment hardening (2026-11-12)
- A server started without `DEBUG` refuses a placeholder or short secret key, also outside production; `make setup` writes a
  generated key into the root `.env`.
- The stack runs Django's deployment checks on every start; in production an error stops the start, elsewhere they are logged.
- Every response of the web server carries a Content-Security-Policy (exceptions and their reasons are in `frontend/nginx.conf.template`).
- The sign-in API description is only served in development (`DEBUG`).

### Batch review WP-075, WP-072, WP-074, WP-096 (2026-11-12)
- Links to a web address that several projects use find the copy a project is connected to even when many public copies exist.

### WP-096: A conserFAIRy web address is defined by one project only (2026-11-12)
- Importing a file that carries conserFAIRy web addresses as a fixed or continued project is refused: a newer edition of a
  conserFAIRy project is a new published version of it, not a second project. The message names no project.
- Reusing a conserFAIRy data model keeps its element addresses as references to one published version of the original, which the
  new data model then builds on; elements no readable published version contains are refused.
- Links to conserFAIRy web addresses lead to the project that defines them, never to a copy that reuses them. Look-alike spellings of
  the conserFAIRy address (http/https, upper case, encoded slashes, `..`, default ports) count as conserFAIRy addresses.

### WP-097: Forms find only published terms of a vocabulary (2026-11-12)
- Forms and form bindings of other projects find a vocabulary's terms only once they are in a published version; labels and
  deprecations stay current. Terms added since the last version appear with the next one.
- The form designer marks vocabularies without a published version ("not published yet"). A value outside the latest version gets
  the existing "outside the part of the vocabulary" warning.

### WP-095: Version web addresses; a data model builds on one published version (2026-11-12)
- Every published version of a conserFAIRy project has its own web address (`…/<short name>/version/<version>`); imported files keep
  their `owl:versionIRI`. Shown in the technical details of the overview and in the versions API.
- A data model that builds on another one now names the published version it builds on; the overview lists it under "Builds on".
  `owl:imports` in an imported file point to that exact version, or to the latest one if only the data model's address is given.
- Existing "builds on" links of development databases are dropped by the migration.

### WP-074: Browser copies keep their base version (2026-11-12)
- The form designer no longer overwrites a colleague's save: an unchanged copy switches to the newest version with a short note;
  a changed copy meets the existing "changed by someone else" dialog on save.
- Restoring unsaved changes from the browser keeps what others saved in the meantime (merged, or you are asked which value to
  keep). Older stored changes say when the record was saved after them. The form stays read-only until you restore or discard.
- Two people changing different fields of one section no longer conflict, even when a field is called "identifier".
- An open record form follows a new form version of the project and says so; your input stays.

### WP-072: Same web addresses in several projects (2026-11-12)
- Importing a file or setting an own web address prefix now says when another project you can see already uses the same web
  addresses (with a link to it). It is only a note: the import or save goes through. Projects you cannot see are never mentioned.
- Links to a web address that several projects hold now point to a predictable place: the own project, then projects it is
  connected to (imported data models, vocabularies of the form), then a single public project. Private projects of others are never
  linked to; before, a private copy could break links of public projects.
- A project or entry that other projects link to can be deleted again: their links stay as plain web addresses. The message for a
  blocked delete names entries of the same project only.
- The form designer keeps the vocabulary you picked when copies of it exist. Seeds and `make demo` load nothing new when the same
  files are already seeded under other short names.

### WP-075: Record writes and pin under one lock (2026-11-12)
- Saving or deleting a record and re-pinning a form now run one after another: a record saved while the form changes is checked
  against the new form (before, it could be stored against the old one and then block every later re-pin).
- After a re-pin to a form with another record type, every record takes the new type (list filter, API and export agree; Q57).
- The generic resources API no longer writes into documentation projects (404); records are changed only through the records API.

### Docs: leaner agent context (2026-11-11)
- `docs/STATUS.md` condensed from ~2,200 to ~600 words (where things live and which rules hold; details stay in the code).
- Decided questions moved to `docs/archive/decided-questions.md` (37 rows), finished MVP roadmap phases to `docs/archive/roadmap-mvp.md`;
  `make next` reads the archive too. AGENTS.md: agents skip `docs/archive/` unless a package cites a row.

### WP-073: App frame (2026-11-10)
- Header: tools.LEIZA on the left; LEIZA Department of Scientific IT and a light/dark switch (Light / Dark / System) on the right.
  The app now follows the system's dark mode until you choose; the `d` key shortcut and the server status dot are gone.
- Footer on every page, including sign-in: NFDI4Objects and LEIZA logos (LEIZA red in light mode), "MIT License | Leibniz-Zentrum für
  Archäologie (LEIZA) 2026", the authors, and links to LEIZA's Impressum and Datenschutz. "A service of NFDI4Objects" is removed.
- Sidebar shows "conserFAIRy" larger, without the tagline. The project is MIT-licensed (`LICENSE`).

### WP-026: MVP demo (2026-11-10)
- `make demo` loads the thesaurus, the KuR data model, the KuR form and an invented example documentation: an early medieval disc
  brooch with garnet inlays, documented from the soil block to the showcase (two condition assessments, X-radiography, XRF, a fibre
  sample, the conservation intervention, risk and preventive conservation), and a glass bead necklace from the same grave.
  `make demo STACK=1` does the same in the Docker stack. Running it again changes nothing.
- Fixes found while preparing the review: "Saved." now also appears after the first save of a new record; "My projects" lists only
  projects you are a member of (not every public project); new members start as viewers; the invented example in `fixtures/build/`
  uses valid Getty AAT and thesaurus addresses.
- New guides: `docs/install.md` (dev setup, Docker stack, ORCID sign-in, site admins, theme) and `docs/demo.md` (demo script).
- The browser tests cover five flows, including picking a thesaurus term with completeness check and download, and a read-only viewer.

### WP-071: Plain language first (2026-11-10)
- Pages speak plain language (ADR-0023, glossary in German and English): forms instead of profiles, versions instead of releases,
  web address instead of URI, completeness check instead of SHACL report. Web addresses, namespaces and the full import report sit in a
  closed "Technical details" panel.
- Every page has one main button; imports, downloads and delete moved into menus. Documentation projects open on their records.
- "New project" asks what you want to do; for documenting, the form version is chosen right there, so the project is ready in one step.
- Imports ask one question ("Do you want to change it here?") with the recommended answer preselected and show a short summary
  ("1024 terms, 19 notes"); the completeness check lists missing fields by their names, grouped by record.
- Follow-up: an instance can name its recommended form (`VITE_RECOMMENDED_FORM`, the form's web address; here the original KuR form).
  It is preselected and marked "(recommended)" for new documentation projects. `npm run typecheck` now really checks the app code.

### WP-028: Instance theme and branding (2026-11-10)
- The NFDI4Objects look is now an instance theme (`VITE_THEME=nfdi4objects`); other installations get a neutral default theme.
- Text is set in PT Sans; primary buttons are dark blue with white text and all colour pairs meet WCAG AA, in light and dark mode.
- NFDI4Objects and LEIZA appear as publishers in a footer and on the sign-in pages; the sidebar says "A service of NFDI4Objects".
  The publisher logos are installed per instance and are not part of the repository.

### Review WP-069, WP-070 (2026-11-10)
- IRIs in records: a trailing line break or invisible spaces (e.g. U+FEFF) are now refused by the server too, as in the form.
- Choice fields on number fields store numbers, so they save and match their allowed values.

### WP-022: Profile editor as a form designer (2026-11-10)
- Profile projects have a **Form** tab that looks like the record form: sections with field cards. Editors set how important a field is,
  whether it may be entered more than once, label and help text (German and English), input type, allowed values and the vocabulary
  (and starting terms) for term fields, move and remove fields and edit sections, then save. Technical details (CRM path, classes) stay
  in a closed panel.
- Saving is refused when someone else saved in between (the dialog offers reload); widgets must fit the field's value kind.
- "Publish version" on the releases tab of every project; "Make my own copy" on profiles (fixed profiles are read-only).

### WP-069: Input types from the profile (2026-11-10)
- Date fields get a calendar next to the text input (free text such as "1990er" still saves, with a format warning).
- Yes/no fields offer Yes / No / Not stated; nothing is stored until one is picked, and "No" is exported as `false`.
- Choice fields show option labels in the UI language (from `rdfs:label` in the shapes); up to five options as radio buttons, more as a
  dropdown. Profile options are now `{value, label}`; literal `sh:in` lists are imported too.
- KuR profile `0.3`: input types from the scheme table (`fixtures/build/conceptsData.csv`): 4 yes/no fields, Erfassungszeitpunkt as one
  choice field with four options defined in the profile, labelled units. New dependency `react-day-picker` (shadcn `calendar`).

### WP-070: IRI checks in records (2026-11-10)
- Concept and reference IRIs with spaces or characters not allowed in IRIs are rejected when a record is saved (the form shows the
  field); plain web-address fields keep the value and show a format warning. Form and server use the same rule.
- Record and profile schema ETags carry a schema version, so browsers refetch schemas after generator changes.

### WP-057: e2e on its own database (2026-11-10)
- `make e2e` recreates and migrates a throw-away database (`<db>_e2e`) per run and starts its own servers on ports 8001/5174; the dev
  database and running dev servers are no longer touched. New command `manage.py e2e_database` (development/CI only).

### WP-024 follow-up: unsaved changes and record keys (2026-11-10)
- Leaving a record with unsaved changes asks first on every navigation, including browser back/forward (data router + `useBlocker`).
- Unsaved form data is kept as a draft in the browser and offered again when the record is reopened; saving or deleting removes it.
- Repeated entries keep stable keys; record keys of same-named properties from different namespaces are `name~2` instead of the full IRI.

### WP-025: Record export and SHACL report (2026-11-10)
- RDF export (Turtle, JSON-LD) of one record, all records of a documentation project, and of a release exactly as released; download
  links on the record page, the record list and the releases tab. The export names the profile release it conforms to.
- SHACL report on demand (pyshacl against the pinned profile's shapes), per record with a jump to the field, or per project; never blocks.
- Documentation release snapshots now record the pinned profile release. `pyshacl` moved from dev to runtime dependencies.

### WP-024: Documentation records (2026-11-10)
- Records API for documentation projects: create, read, update, delete, list with hint filter; validated against the pinned profile
  release (structure errors → 422, conformance → stored issues); 409 with the current record on concurrent edits; pinning re-checks all
  records. References accept a local/legacy `{identifier}`; `…/records/identifiers` suggests identifiers already used in the project.
- Record form generated from the pinned profile (own renderer): all field kinds, sections, repeats, drill-down, groups as navigation,
  obligation filter (mandatory + "mandatory if applicable" shown first), live hints and stored issues, explicit save, three-way merge with a
  conflict dialog. Records tab with issue badges; pin dialog on the overview. e2e: pin KuR, create a record, warning count drops.
- Removed the WP-019 spike and the unused `react-hook-form` and `ajv-formats` packages.

### WP-045: Member management UI (2026-11-10)
- Members tab for every project kind (`/p/:slug/members`): name, ORCID iD (link to orcid.org), role. Owners add members by ORCID iD
  (format checked before sending), change roles and remove members after confirmation; leaving a private project returns to the list.
- API messages (unknown ORCID user, already a member, last owner) are shown in the dialog or above the table.
- shadcn `select` added (part of the existing `radix-ui` package, no new dependency); test setup stubs pointer capture for it.

### WP-046: KuR seed with four obligation levels (2026-11-10)
- `fixtures/build/build.py` reads the original metadata scheme (`fixtures/build/scheme.ttl`, `ocmp:JYGNTK`) and joins it by notation:
  the KuR shapes seed (`0.2`) now has 61 mandatory, 32 conditional, 35 recommended and 25 optional fields (before: mandatory/optional only).
- Recommended fields get `sh:minCount 1` + `sh:Warning` (ADR-0010); an empty KuR record gives `info` issues for them. Split alternatives of a
  mapping row are `conditional` (from mandatory) or `optional` (from recommended).

### Review WP-020 (2026-11-10)
- Create and import forms no longer drop server field errors that have no input (e.g. a too-long title language); they go to the alert.
- Service errors may name the request `field` they belong to (Q39): a taken or frozen slug and namespace errors now appear at that input.

### WP-023: VocabularyPicker (2026-11-10)
- `VocabularyPicker` for concept fields: debounced search over the bound sources (scheme and branch restriction, results grouped by
  source, keyboard selection), lazy browse tree starting at the binding roots, `select: "leaf"` rule, manual URI entry (resolved to a label
  or saved as unverified), free text (ADR-0021), and a value display with path and URI tooltip. Ready for the record form (WP-024).
- New dependency `cmdk` (via shadcn `command` + `popover`, for accessible keyboard search); `TooltipProvider` in the test render helper.

### WP-021: read-only browsers for vocabularies and ontologies (2026-11-10)
- `GET …/resources/tree?type=` serves concept, class and property hierarchies (registry hierarchy field, `rdfs:label` for OWL); nodes
  carry `status`; ETag per type; types without a hierarchy → 422.
- Vocabulary tabs: concepts as a paged table (notation, label, broader, definition, status; one display language) or a lazily rendered tree
  with filter; concept scheme panel. Ontology tabs: class tree, property table (domain/range, deprecated and foreign badges).
- Detail side panel for any element (`?item=`): URI, notation, path, all stored values by the property registry, children.

### WP-020: app shell, project pages, imports and three-file setup (2026-11-10)
- Project list with kind filter, create dialog (all kinds, mode `new`), project page with tab routes (overview with import report,
  releases with JSON download) and owner-only delete; the placeholder dashboard, breadcrumb, search box and demo navigation are gone.
- Import dialog for vocabularies, ontologies and profiles: ADR-0020 mode questions, dry run with report before the import; three-file setup
  wizard (vocabularies → ontology → profile, not transactional). One report renderer for all kinds (labels, truncation with totals, safe links).
- `GET /api/projects/{slug}` returns `import_report` (`ProjectDetailOut`); the list does not.
- Playwright e2e: `make e2e`, CI job `e2e`, login via `manage.py e2e_session` (development/CI only). New dev dependency `@playwright/test`.
- ESLint's hardcoded-text rule now covers component subfolders; new shadcn parts `table`, `badge`, `radio-group`, `alert-dialog`;
  shadcn files import `cn` from `@/lib/utils` (the unrelated npm package `cn` is removed).

### Review WP-015, WP-016 (2026-11-09)
- SHACL profile import: paths longer than 30 steps are rejected (ends blank-node shape cycles, which crashed the import with a
  `RecursionError`), and the walk has a budget of 10 000 property shapes (shared sections no longer expand exponentially). Q36 added.

### WP-017: profile → JSON Schemas, UI schema and SHACL export (2026-11-09)
- `ProfileTree` (record keys: property local name, `^` for inverse, `@Class` for qualified steps; arrays at `repeat_at`), shared by
  `ProfileSchemaBuilder` (structure/conformance 2020-12, UI schema), `RecordValidator` (structure blocks; conformance issues incl.
  `concept.free_text`, `concept.unverified`, `binding.outside` via `BindingChecker`, `value.format`, `value.option`) and `ShaclProfileWriter`.
- API `GET /api/projects/{slug}/profile/schema?kind=structure|conformance|ui`, `GET …/profile/shapes.ttl` (ETag by project revision).
- Profiles are stored in a canonical field order and with default datatypes for number/date fields (lossless round trip).
- WP-016 fixes found here: `repeat_at` of fields inside sections now indexes the full path; qualified fields with a class keep their value kind.
- New dependencies: `jsonschema` (record validation, approved), `pyshacl` dev only (SHACL-SHACL check of exported shapes, approved).
- Tests: `core/tests_profile_schema.py` (builder per kind, validator block vs warn, KuR + fixture round trip, pyshacl meta check, API).

### WP-016: profile projects and SHACL profile import (2026-11-09)
- `Profile` model + `Project.pinned_profile_release` (migration `0006`); profile schemas with the relaxed path model (Q28/Q33-D6) and
  `repeat_at`; `ProfileService` (create, update of the working copy, derive from a release, pin); profile data in release snapshots.
- `ShaclProfileMapper` on the importer base: header, groups, sections (named node shapes, cap 10 per ADR-0022, cycles → reference),
  intermediate, qualified and inverse steps, value kinds, widgets (`dash:editor` only when not the default), `sh:in`, `cfy:binding`; strict per
  Q27, unsupported constructs (`sh:or`, sequence paths, …) reported with location. `ProfileImportService`: the ontology must be in the app and
  visible (Q33-D5), frozen/continued with base release.
- API: `GET/PUT /api/projects/{slug}/profile`, `POST …/profile/derive`, `PUT …/profile/pin` (owner of the documentation project),
  `POST /api/projects/import/profile`; `manage.py seed_profile`. Bindings without `source` are resolved by scheme URI at use time
  (`VocabularySourceService.by_scheme`, also in `BindingChecker`). Registry prefixes `cfy:`, `sh:`, `xsd:`; `same_iri` moved to `identifiers`.
- Tests: `core/tests_profiles.py` (each construct, strictness, ontology rule, parser security, update/derive/pin, API permissions,
  KuR summary snapshot).

### WP-018: vocabulary sources, internal adapter, picker API (2026-11-09)
- `VocabularySource` (migration `0005`: `pg_trgm` extension, GIN trigram indexes on lowercase `prefLabel`/`altLabel`, internal sources for existing
  vocabulary projects). `ProjectService.create` adds the internal source of every vocabulary project (explicit call, no signal; Q29).
- `services/sources/`: `VocabularyAdapter` interface and `ConceptRef`, `InternalAdapter` (search by substring or fuzzy word similarity ranked by
  similarity, branch restriction via descendants, roots/children/ancestors path/get; deprecated concepts are not offered), `VocabularySourceService`,
  `BindingChecker` for WP-017 (Q30).
- API `GET /api/sources` and `/api/sources/{id}/search|roots|children|ancestors|concept`; `SourcePermissions`: internal sources exactly when the
  project is readable (others 404), remote sources for logged-in users, disabled ones for site admins only. `django.contrib.postgres` enabled
  (part of Django, no new dependency). Seed search measured < 100 ms in the test.

### WP-015: ontology import, modes frozen/continued/reused (2026-11-09)
- Shared importer base instead of a copy: `RdfMapper`/`MappedImport` (`importers/mapping.py`) and `ProjectImportService` (`importers/base.py`);
  `SkosMapper` and `VocabularyImportService` now build on them (behaviour unchanged).
- `OwlMapper`: OWL and RDFS terms (`rdfs:Class`, `rdf:Property` by range), labels, comments, `skos:definition`, `subClassOf`/`subPropertyOf`,
  one domain/range (missing ones reported, Q28), external terms as `{"uri"}`; restrictions, class expressions, equivalences and property
  characteristics ignored and counted; title from `dcterms:title`, `dc:title` or `rdfs:label`.
- `OntologyImportService`: base release for frozen/continued (`owl:versionInfo`), none for reused (new project URI, provenance);
  `owl:imports` resolved only against ontology projects the importer can see. `POST /api/projects/import/ontology`, `manage.py seed_ontology`.
- Registry: `hierarchy` per type; `ResourceService` checks cycles for every hierarchy (also multi-parent `subClassOf`), reused elements read-only
  / never deprecated / removable after a release. `GraphService.ancestors(external=True)`.
- Tests: `core/tests_ontology_import.py` (mapping, strictness, parser security, modes, imports, API permissions, KuR seed acceptance);
  the network-block fixture moved to `core/conftest.py`. Seed `kur-ontologie.ttl` regenerated by `fixtures/build/build.py`.

### Review: batch WP-004, WP-005, WP-014 (2026-11-09)
- All three pass. Fixes: imported `replaced_by` references are validated with `Ref` (rejects non-http(s) URIs); only a true
  `owl:deprecated` marks a concept deprecated; the ORCID uid check accepts ASCII digits only.; the auth callback page forwards allauth's
  provider error code to the error page instead of "unknown error".

### WP-019: spike form renderer, RJSF vs own (2026-11-09)
- Fixture structure/conformance/UI schema, concept picker and reference ("create new" dialog) stubs, shared ajv `RecordValidator`.
- Prototype A (RJSF 6 + `@rjsf/shadcn`) and B (own renderer + react-hook-form), one RTL test each; comparison in `docs/spikes/wp-019.md`
  (B: 94 kB vs 210 kB gzip; warnings, object pickers, depth rule and i18n first-class). Recommendation: own renderer. A removed (commit `22b61dd`).
- Dependencies kept: `react-hook-form`, `ajv`, `ajv-formats`; shadcn `dialog`. Removed again: `@rjsf/*`. Q8 awaits the human decision.

### WP-014: RDF vocabulary import, modes frozen and continued (2026-11-09)
- `core/services/importers/`: `RdfReader` (format whitelist, size limit → 413, no network: remote JSON-LD contexts rejected before parsing,
  RDF/XML external entities not resolved, raw expat pre-pass because rdflib's xml.sax path needed minutes for an entity bomb),
  `SkosMapper` (exactly one scheme; registry-driven mapping incl. agents; narrower-only hierarchy → broader; `owl:deprecated`/`dcterms:isReplacedBy`;
  strict per Q27, only literal web links dropped; report with license, detected namespace, unknown predicates), `VocabularyImportService`.
- `POST /api/projects/import/vocabulary` (multipart; `dry_run` rolls the complete import back and returns the report); `import` is a reserved slug.
- `manage.py seed_vocabulary` (idempotent, public by default, no owner) replaces the WP-011 spike command; `ResourceService.bulk_create`
  takes deprecations; `ProjectService.create` adds the owner only for a logged-in user; `ConceptSchemeService.project_fields`.
- `ConceptScheme.subject` is keywords per language (seed uses literal keywords; Q26 to confirm). Setting `UPLOAD_MAX_BYTES` (50 MB).
- WP-004 follow-up: allauth check `account.W001` silenced (email optional at signup; local password login is disabled).

### WP-004: auth client from the allauth spec; ORCID email optional (2026-11-09)
- `make api` also exports allauth's headless spec (`manage.py export_allauth_spec` → `frontend/openapi/allauth.json`) and generates
  `frontend/src/api/allauth/`; `src/lib/auth-client.ts` is a thin wrapper (no hand-written requests left); CSRF setup shared in `api-client.ts`.
- `ACCOUNT_SIGNUP_FIELDS = ["email"]`: ORCID accounts with a private email can sign up (Q7); the `orcid_email_missing` page/branch is removed.
- `HeadlessAdapter` adds `orcid` to allauth's user payload (and spec); `ACCOUNT_USER_DISPLAY` = the ORCID name. User menu shows the ORCID iD
  when there is no email. `scripts/test.sh` allows `fetch(` only in `src/api/`.

### WP-005: custom user model (2026-11-09)
- New app `users`: `User(AbstractUser)` with `orcid` (unique, nullable for `createsuperuser` accounts, format check constraint) and
  `display_name`; `AUTH_USER_MODEL = "users.User"`; admin with ORCID search.
- `OrcidSocialAccountAdapter` sets `orcid` from the verified ORCID uid and `display_name` from the ORCID record on signup and every login;
  refuses logins without a valid ORCID iD. `UserDirectory` no longer queries `SocialAccount`.
- `make db-reset` (needed once: the user model swap requires a fresh database; local dev/stack database was reset).

### WP-013: releases and base releases (2026-11-09)
- `Release` (project, version, snapshot, created_by; unique per project; `save` refuses changes). Snapshot = project metadata + all resources
  (local_id, type, status, replaced_by, data) sorted by `local_id`; download with sorted keys is byte-identical for the same state.
- `ReleaseService.create` (editor/owner; not for `frozen` or `staging` projects), `create_base` (importers, default version `"1"`); version format Q25.
- `ResourceService.delete` refuses resources contained in a release ("deprecate instead"); `frozen` projects refuse resource writes (409).
- API: `GET/POST /api/projects/{slug}/releases`, `GET …/releases/{version}`; permission matrix tests; seed thesaurus (1024 concepts) released in < 2 s.

### WP-027: project modes, namespaces, concept scheme model, replacement references (2026-11-09)
- `Project.origin` = `new`/`frozen`/`continued`/`reused` (migration `native`→`new`, `uploaded`→`frozen`); `Project.namespace`/`uri`
  (`HttpUri`, namespace ends with `/` or `#`, never under `BASE_URI`); writable on create and by the owner on update until the first release,
  namespace refused once minted resources exist (Q24). `ProjectOut` adds stored and effective namespace/URI.
- `UriBuilder` builds per resource (absolute `local_id` as is, else namespace + `local_id`) and gives `project_uri`; `ResourceService`
  mints notations for API creates in every mode, `bulk_create` accepts full-URI local ids in any mode.
- `ConceptScheme` Pydantic model (title, description, license, creator/contributor/publisher as `{orcid?, name}`, subject, seeAlso, comment;
  `hasTopConcept` derived), registered as project-level type (not creatable as a resource); `ConceptSchemeService`; `GET/PUT …/scheme`.
- `Resource.replaced_by` is a `{"ref"}`|`{"uri"}` reference mirrored as `dcterms:isReplacedBy` link (migration converts FKs and adds links);
  deprecate API takes the reference. `GraphService.roots` for top concepts. `Orcid` type moved to `schemas/fields.py`. Q26 (subject type) to verify.

### WP-003: generated API client, i18n, frontend conventions (2026-11-09)
- Generated TypeScript client for the app API (`@hey-api/openapi-ts` 0.99.0, dev dependency, pinned exactly: 0.x has breaking minors) with
  fetch client, SDK and TanStack Query options in `frontend/src/api/app/`, from the committed spec `frontend/openapi/app.json`
  (folder instead of a single `openapi.json`, so WP-004 adds `openapi/allauth.json` next to it). `make api` exports and regenerates without a
  running server; CI step `make api-check` fails on a stale client. Backend: `ninja` in `INSTALLED_APPS` (export command), operation ids are
  the view function names (uniqueness test), `HealthOut` response schema.
- `src/lib/api-client.ts`: same-origin cookies, `X-CSRFToken` on unsafe methods (tested). `useHealth` + header status indicator use the client.
- i18n: `i18next` + `react-i18next` (dependencies), all existing UI strings in `src/i18n/{de,en}.json`, typed keys, language switch
  (stored in `localStorage`, else browser language) in the user menu; the logged-out user button is now a menu (sign in + language).
- ESLint: `dangerouslySetInnerHTML` rejected everywhere (via `no-restricted-syntax`, no `eslint-plugin-react` needed); hardcoded UI text
  rejected in app components. `scripts/test.sh` rejects `fetch(` outside the generated client and `auth-client.ts`. Test conventions in `frontend/README.md`.

### Review close WP-002, WP-010 (2026-11-09)
- Slug, language-tag and notation validators use `fullmatch`: a trailing newline (`"abc\n"`, `"de\n"`, `"ABC234\n"`) is rejected (422).
- WP-002 and WP-010 reviewed → `done`; tag `reviewed` moved.

### Specs: import modes, namespaces, concept scheme model (2026-11-09)
- ADR-0020 (new): import asks frozen/editable → continue own work or reuse as new work → namespace; modes `new`/`frozen`/`continued`/`reused`;
  reused concepts get new URIs + `exactMatch`, reused ontology elements keep theirs (only the ontology URI is new); published = contained in a release;
  deprecation = `owl:deprecated` + `dct:isReplacedBy` (internal or external), imported as well; resolver serves only the conserFAIRy namespace.
- Amended ADR-0002, 0004, 0008, 0011, 0014, 0016; domain model (`Project.origin` modes, `namespace`, `uri`; `Resource.replaced_by` as reference);
  `import-formats.md` (one scheme per file, deprecation, namespace detection); Q23 decided, Q18/Q21 updated.
- New draft WP-027 (modes, namespaces, `ConceptScheme` model + API, replacement references); WP-013/014/015 drafts and roadmap rows 021, 037, 038, 039, 040 updated; backlog: URI-pattern dialog, DANTE write-back.

### Review fixes WP-002, WP-010, WP-011 (2026-11-07)
- Production refuses placeholder or short `SECRET_KEY`s (not only `django-insecure…`).
- nginx: security headers also on `/assets/` responses.
- Resource list: `parent` no longer drops the `type`/`q` filters and the order; tree `lang` must be a language tag (422 otherwise; it ended up in the ETag header).
- Last-owner invariant is concurrency-safe (project row lock; permission re-checked after the lock); `license` must be an http(s) URI or empty;
  concurrent slug rename returns 409 instead of 500.

### WP-012 Notations and URIs (2026-11-06)
- `BASE_URI` setting (required in production, normalized); `NotationGenerator` (6 chars, retries, legacy mode for imports); `UriBuilder`.
- Native concepts: generated or validated notation = `local_id`, `notation` not stored; uploaded projects need the original URI.
- API: computed `uri` on resources; changing `local_id` or notation returns 409.
- Docs: internal native links keep `target_uri` empty (derived from `BASE_URI`, ADR-0002/0015).

### WP-011 Resources, links, registry, graph (2026-11-06)
- `Resource`/`ResourceLink` models (text ids, RESTRICT on link targets, ADR-0015 indexes).
- `Concept` Pydantic model with `rdf_field` metadata; `PropertyRegistry` introspected from it (ADR-0016); shared field types (`HttpUri`, `LangListMap`, `Ref`).
- `GraphService` (recursive CTEs, single-query tree), `ResourceService` (validation, links, cycle check, revision, delete guard, bulk import).
- Resource API with pagination, search, parent filter, tree with ETag; registry API.
- Spike with the real thesaurus and 50 000 synthetic concepts: all targets met after two fixes (`docs/spikes/wp-011.md`).
- Shared test helpers (`core/testing.py`, `core/conftest.py`); 302 backend tests.
- Seed finding: 19 `rdfs:seeAlso` citations → `docs/import-formats.md` corrected (move to `dcterms:source`).

### WP-010 Projects, memberships, permissions (2026-11-06)
- Models `Project` (all fields of the domain model except `pinned_profile_release`, added in WP-016) and `Membership`; admin.
- `core/permissions.py: ProjectPermissions` (matrix incl. public = contributor for logged-in users, superuser = owner).
- `ProjectService`/`MembershipService`: create (creator = owner), update, delete (409 when released), members by ORCID, last-owner invariant (409).
- API `/api/projects` and members; session auth + CSRF on writes; 404 for private projects of others; slug rules with reserved list.
- 130 tests: endpoint × actor × visibility matrix, last owner, slugs, CSRF. `core` split into `models/`, `schemas/`, `services/`, `api/`.

### WP-002 PostgreSQL and Docker (2026-11-06)
- PostgreSQL only (`DATABASE_URL`, no SQLite); WhiteNoise for static files; `STATIC_ROOT`.
- Production refuses the default `SECRET_KEY` (new guard; security block itself unchanged).
- `backend/Dockerfile` (uv, non-root, Gunicorn, entrypoint: wait for db, migrate, collectstatic), `frontend/Dockerfile` (unprivileged nginx,
  SPA fallback, proxy with forwarded proto, 50 MB upload limit), `docker-compose.yml` + `docker-compose.dev.yml`, root `.env.example`.
- Make targets `db`, `up`, `down`, `logs`, `backup`, `restore`; `make setup/test/dev` start the db unless `DATABASE_URL` is set; CI uses a Postgres service.
- Fixed: `HEADLESS_SERVE_SPECIFICATION` needs `django-allauth[headless-spec]` (the container's system check failed); a test now runs `manage.py check`.
- New dependencies: `gunicorn` (WSGI server), `whitenoise` (static files), allauth extra `headless-spec`.

### Workflow (2026-11-06)
- Trunk-based development: pre-push hook runs `make test` (`make hooks`, part of `make setup`); local review before push for `review`-tier packages.
- E2E: Playwright starts in WP-020 (first flow), completed in WP-026.

### WP-001 Baseline (2026-11-06)
- Frontend: vitest + jsdom + React Testing Library (`npm test`, part of `scripts/test.sh`), smoke test for the dashboard route,
  `renderWithProviders` test helper; Vite proxies `/api`; removed scaffold exports from `App.tsx`.
- Backend: removed the obsolete uv workspace entry; lock file regenerated.
- `fixtures/csv/sample-vocabulary.csv`; README documents `docs/` and CI; `.clineignore` removed.

### Planning (2026-11-06)
- Roadmap replanned MVP-first (import vocabulary + ontology → profile → records → export); WP ids renumbered by phase.
- New ADRs 0015 (graph queries), 0016 (Pydantic models as property registry), 0017 (records: structure blocks, conformance warns),
  0018 (input validation and output encoding); amendments to 0001, 0003, 0010, 0012; ADR index `docs/adr/README.md`.
- Domain model updated to all ADRs (staging, languages, metadata, revision, imports, issues, profile seed, TextField conventions).
- Draft packages WP-003, WP-013…019; ready packages WP-001/002/010/011/012 updated (CI, seeds, section pointers).
- Agent setup: shorter AGENTS.md with a section-based reading protocol, `docs/review-checklist.md`, `review` status in `make next`,
  roadmap consistency check; GitHub Actions CI; `plan/` removed, drafts kept in `docs/reference/`; seed data in `fixtures/seeds/`.
- ADR-0019: profiles are their own projects; SHACL (+ `sh:order`/`sh:group`, DASH editors, `cfy:` annotations) is the profile import/export format.
  `docs/import-formats.md` specifies SKOS/OWL/SHACL input and lists the changes the seeds need. ADR-0010 rewritten; namespace lowercase (`conserfairy`).
- Backend dependencies: removed `linkml`, added `rdflib`. New draft WP-004 (allauth client from its OpenAPI spec, optional ORCID email).

### Backend

#### Security
- **Env-driven configuration**: `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`,
  `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and `FRONTEND_BASE_URL` are now
  read from `.env` instead of being hardcoded in `settings.py`.
- **Production hardening block**: setting `ENVIRONMENT=production` now enables
  HTTPS-only cookies (`SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`),
  `SESSION_COOKIE_HTTPONLY`, `SECURE_SSL_REDIRECT`, HSTS, and
  `SECURE_REFERRER_POLICY`. See `backend/djangoproject/settings.py`.
- **Tightened ORCID scope** from `["/authenticate", "/read-limited"]` to
  `["/authenticate"]`. The login flow only needs `/authenticate`; data-access
  scopes should only be added when profile data is actually required.
- **ORCID provider config made env-driven**: `ORCID_CLIENT_ID`,
  `ORCID_CLIENT_SECRET`, `ORCID_BASE_DOMAIN` (sandbox vs. production), and
  `ORCID_MEMBER_API` are configured via `.env`.
- **Removed debug adapter** (`djangoproject/adapters.py`) and the commented-out
  temporary `LOGGING` block that printed auth/social-login internals.

#### Structure
- **Renamed `djangoapp` → `core`**: the starter app was an unused scaffold
  (its empty `models.py`/`views.py`/`admin.py` were never registered in
  `INSTALLED_APPS`). Replaced with a real `core` app that is registered and
  hosts the API.
- **Added Django Ninja API** in `core/api.py` with a `GET /api/health`
  endpoint, wired at `/api/` in `djangoproject/urls.py`.

#### Testing
- Added `[tool.pytest.ini_options]` (`DJANGO_SETTINGS_MODULE`) and `[tool.ruff]`
  config to `pyproject.toml`.
- Added `core/tests.py` covering the health endpoint and the headless allauth
  session/provider mechanics the SPA relies on.
- **Added a mocked ORCID end-to-end test** (`core/tests_e2e_orcid.py`) that
  drives the real allauth flow — login redirect, callback, token exchange and
  profile fetch — while mocking the external ORCID HTTP endpoints via the
  `responses` library. Deterministic and CI-safe (no sandbox credentials or
  network needed). Covers the happy path (user created + authenticated) and
  rejection of a forged/invalid OAuth state.
- Added `responses` to dev dependencies and updated `uv.lock`.

#### Scripts & tooling
- Added `backend/scripts/`:
  - `setup.sh` — installs deps via `uv` and applies migrations.
  - `test.sh` — runs pytest + ruff, then removes `__pycache__`/`.pytest_cache`
    so the working tree stays clean.
  - `dev.sh` — starts the Django dev server on `127.0.0.1:8000`.

#### Docs
- Rewrote `backend/README.md` (setup, env variable reference, commands).
- Expanded `backend/.env.example` to document every environment variable.

### Frontend

#### Auth client
- **Hardened `src/lib/auth-client.ts`**: removed dead/unused exports
  (`getProviders`, `settings`, `Client`) and debug logging; added a centralized
  `AUTH_CALLBACK_URL` constant built from `window.location.origin`.
- **Fixed a hardcoded callback URL**: `nav-user.tsx` used a literal
  `http://127.0.0.1:5173/auth/callback`; both `nav-user.tsx` and `auth-error.tsx`
  now use the shared `AUTH_CALLBACK_URL`.
- Removed a debug `console.log` from the OAuth callback page.

#### Lint
- Fixed the pre-existing `react-hooks/set-state-in-effect` in
  `auth-error.tsx` by deriving the error object from URL params instead of
  setting state in an effect.
- Configured ESLint (`eslint.config.js`) to skip `react-refresh` /
  `set-state-in-effect` rules for shadcn/ui scaffold files
  (`src/components/ui/**`, `src/hooks/**`), which intentionally export
  helpers and query the browser inside effects. ESLint now passes with zero
  errors.

#### Scripts & tooling
- Added `frontend/scripts/`:
  - `setup.sh` — installs npm dependencies.
  - `test.sh` — runs typecheck + lint + build, then removes `dist/` so the
    working tree stays clean.
  - `dev.sh` — starts the Vite dev server on `127.0.0.1:5173`.

### Repository / tooling

- **Removed committed build artifacts from git tracking**:
  `backend/db.sqlite3` and `__pycache__/*.pyc` files were accidentally tracked
  despite being in `.gitignore`. They are now untracked.
- Added a root `.gitignore` covering Python, Node, Django, and editor artifacts.
- Added a root `Makefile` orchestrating the subproject scripts:
  `make setup`, `make test`, `make dev`, `make clean`.
- Added a root `dev.sh` that starts the backend (background) and frontend
  (foreground) together, cleaning up the backend process on exit.

### Notes

- The official `@allauth/allauth` JS client is not published on the public npm
  registry (404 on both npm and GitHub Packages), so the existing hand-rolled
  client was hardened rather than replaced. A maintained third-party wrapper
  (`@knowsuchagency/django-allauth`, `react-allauth`) remains an option.
