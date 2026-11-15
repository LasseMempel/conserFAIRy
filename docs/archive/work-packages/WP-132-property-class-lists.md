# WP-132: "Applies to" and "value" as lists of classes

Status: done

Tier: strong+review   ·   Depends on: WP-118   ·   Size: M (one commit series)

## Goal
A property's `domain` and `range` hold several classes with union meaning ("applies to Object or Sample"). The importer reads
`owl:unionOf` in `rdfs:domain`/`rdfs:range`, and the editor and the class graph edit the lists. Lists are the only shape: no
migration and no readers for the old single reference (D1).

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 5; `docs/domain-model.md § Resource data format (JSONB)` (the `domain`/`range`
line); `backend/core/schemas/owl.py` (`OwlProperty`); `backend/core/services/importers/owl.py` (`OwlMapper.skip`, `AXIOMS`);
`backend/core/services/property_candidates.py` (`for_class`, `_describe`); `backend/core/services/exporters/records.py`
(`RecordRdfWriter._ranges`); `frontend/src/lib/ontology-graph.ts` (`targetsOf`, `relationWithout`); `frontend/src/hooks/use-graph-edit.ts`.

## Seams
- `PropertyCandidates` (form designer, `…/candidates`): a property fits a class when the class (or, with `inherited`, a superclass)
  is **in** its domain list; output `range` stays one IRI for one class, `ranges` (new) lists all (D2). Test per case.
- Record export (`RecordRdfWriter._ranges`, free-text node types, ADR-0021): a list range uses its first class (test).
- Existing databases (dev only) hold single references in live rows and snapshots; they are reset after the batch (D1, same human
  step as WP-120). Readers expect lists only; `targetsOf` in `lib/ontology-graph.ts` drops its single-value branch.
- `LinkBuilder` (`ResourceLink` rows): list values of a `multi` field already produce one link per entry (as `subClassOf`); test that
  a two-class domain yields two `rdfs:domain` links and that `GraphService` incoming lookups find both classes.
- Edition import (`EditionWriter` diff by local id): stored rows and freshly mapped rows have the same list shape, so a re-import
  of the same file reports no changes (test with the KuR seed).
- Graph editing (WP-118 `class-graph-connect.test.tsx`): connecting with an existing property appends; removing one edge of a
  property with several classes on both sides asks which end to drop (D3). Existing connect tests pass.
- SHACL import (`ShaclProfileMapper`) does not read ontology domains: none.

## Tasks
1. `core/schemas/owl.py`: `domain`, `range` → `list[Ref] | None`, `multi=True` (registry, so the edit form shows a list input).
   No data migration (D1).
2. `OwlMapper`: a `rdfs:domain`/`rdfs:range` whose object is a blank node `owl:unionOf (A B …)` of named classes becomes the list;
   any other class expression stays an ignored axiom (`skip`). Several plain `rdfs:domain` statements mean intersection in RDFS and
   stay refused/reported as today. Report `union_domains`/`union_ranges` counts.
3. `PropertyCandidates.for_class` and `_describe` read the lists (rank = best rank of any listed class); `RecordRdfWriter._ranges` first
   entry.
4. Frontend: property detail and table show the lists in plain words ("Applies to: Object, Sample"); the registry form gets the list
   input from the registry (`list-inputs.tsx`, nothing new if the generic multi ref input fits); `ontology-graph.ts`
   `relationWithout` removes one class from a list; `use-graph-edit.ts` + `graph-dialogs.tsx`: "use an existing relation" adds the
   two classes to its lists (D3).
5. `docs/import-formats.md § OWL ontology`: replace "at most one `rdfs:domain` and one `rdfs:range`" with the union rule; note that
   the ontology export (WP-047) writes a list of two or more as `owl:unionOf`. i18n de + en; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- Importing a property with `rdfs:domain [ owl:unionOf (ex:A ex:B) ]` stores `domain: [{ref: A}, {ref: B}]`; the report no longer
  counts it as an ignored axiom (test).
- A single `domain` reference (not a list) sent to the resource API is refused as invalid (test).
- `…/candidates?class=B` offers a property whose domain is `[A, B]` (test; permission tests of the endpoint stay green).
- In the graph a property with domain `[A, B]` and range `[X]` draws two edges; connecting C → X with it adds C (RTL test).
- Removing the edge A → X of a property with domain `[A, B]`, range `[X]` removes only A (RTL + `ontology-graph.test.ts`).

## Tests required
pytest: `tests_ontology_import.py` (union domain/range, other class expressions still ignored, a plain domain stored as a one-entry
list), `tests_property_candidates.py` (class in list, inherited), record export first-range case,
link rows for a two-class domain. vitest: `ontology-graph.test.ts`, `class-graph-connect.test.tsx` (append, remove one end),
property detail plain-words list.

## Out of scope
Inverse and equivalent properties (WP-133); value types (WP-124); the designer choosing among several ranges for a section
(WP-136/137: until then the first class is used); an ontology RDF export (WP-047).

## Review focus
Importer path: only blank nodes that are exactly an `owl:unionOf` of named IRIs are read (no nested expressions, no RDF lists of
literals, bounded length: the `MAX_LISTED`-style cap of 50 classes per list, longer → refused with a code).

## Decisions
- D1, decided (human, 2026-11-15): no support for the old data shape while the app is in development: no migration, no readers
  for single references; dev databases are reset after the batch.
- D2: `PropertyCandidates` output. Decided (human, 2026-11-15, as recommended): keep `range` (first class; null for none) for today's designer and add `ranges`
  (all); generated client updated (`make api`). This is an API change, hence `+review`.
- D3: removing one edge when both lists have several classes (domain `[A, B]`, range `[X, Y]`, edge A → X). A union pair cannot
  express "all but A → X". Decided (human, 2026-11-15, as recommended): the confirm dialog asks "Remove A from 'applies to'" or "Remove X from 'value'"; with
  only one class on one side it removes the other side's entry without asking, as today.

## Human steps
After the batch: `make db-reset && make demo` (together with WP-120).

## Result
Done 2026-11-15. Model, importer (`OwlMapper._class_lists`, `_union`, `_rdf_list`: only exact `owl:unionOf` of named IRIs, bounded
walk, cycles/malformed lists ignored), candidates (`ranges`), record export, graph (lists, `relationWith`, `relationWithout(end)`,
`askEnd`), connect menu "Add to an existing relation…", docs. Tests: `tests_ontology_import.py` (union, ignored expressions, cap,
links, API refusal), `tests_property_candidates.py`, `tests_exports.py`, `tests_editions.py` (KuR re-import: no changes),
`ontology-graph.test.ts`, `class-graph-connect.test.tsx`, `resource-detail.test.tsx`. Human step: `make db-reset && make demo` after the batch.

## Review
2026-11-15, Claude Opus 5.5 (batch review Foundation, diff `reviewed..HEAD`). Verdict: **pass**.
- Importer (review focus): `_union` reads only a blank node that is exactly `owl:unionOf` (extra predicates other than `rdf:type owl:Class/rdfs:Class` → ignored axiom), `_rdf_list` walks a well-formed list with a visited set and stops after 51 items; literals or nested expressions in the list → ignored; > 50 → `owl.union_too_long` (coded, de + en). Several plain `rdfs:domain` → `import.value_twice` as before.
- Acceptance criteria each have a test; `make tested` covers the code.
- Seams looked at: `PropertyCandidates.for_class/_describe`, `RecordRdfWriter._ranges`, `LinkBuilder` (generic `multi`), `EditionWriter` (KuR re-import test), frontend readers of `data.domain/range` (`ontology-graph.ts`, `value-types.ts`, `shaped-forms.tsx`, `value-summary.tsx`, `property-table.tsx`, `profile-draft.ts` via `range`). Graph writes go through `useChangeResource` with the read `updated_at` (ADR-0024).
- Check 12: the RDF writer change only picks the first range for free-text node types; no new validation construct, the free-text row of `tests_audit.py` covers it.
- No findings.
