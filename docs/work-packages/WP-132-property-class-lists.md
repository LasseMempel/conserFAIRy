# WP-132: "Applies to" and "value" as lists of classes

Status: draft

Tier: strong+review   ·   Depends on: WP-118   ·   Size: M (one commit series)

## Goal
A property's `domain` and `range` hold several classes with union meaning ("applies to Object or Sample"). The importer reads
`owl:unionOf` in `rdfs:domain`/`rdfs:range`, the editor and the class graph edit the lists, and existing data is migrated.

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 5; `docs/domain-model.md § Resource data format (JSONB)` (the `domain`/`range`
line); `backend/core/schemas/owl.py` (`OwlProperty`); `backend/core/services/importers/owl.py` (`OwlMapper.skip`, `AXIOMS`);
`backend/core/services/property_candidates.py` (`for_class`, `_describe`); `backend/core/services/exporters/records.py`
(`RecordRdfWriter._ranges`); `frontend/src/lib/ontology-graph.ts` (`targetsOf`, `relationWithout`); `frontend/src/hooks/use-graph-edit.ts`.

## Seams
- `PropertyCandidates` (form designer, `…/candidates`): a property fits a class when the class (or, with `inherited`, a superclass)
  is **in** its domain list; output `range` stays one IRI for one class, `ranges` (new) lists all (D2). Test per case.
- Record export (`RecordRdfWriter._ranges`, free-text node types, ADR-0021): a list range uses its first class (test).
- Release snapshots keep the old single-reference shape (immutable, ADR-0004); every backend reader goes through one helper
  `as_refs()` (one or a list → list) and the frontend through `targetsOf` (already accepts both). Test: a pre-migration snapshot
  still gives candidates and graph edges.
- `LinkBuilder` (`ResourceLink` rows): list values of a `multi` field already produce one link per entry (as `subClassOf`); test that
  a two-class domain yields two `rdfs:domain` links and that `GraphService` incoming lookups find both classes.
- Edition import (`EditionWriter` diff by local id): migrated live rows and freshly mapped rows have the same list shape, so a
  re-import of the same file reports no changes (test with the KuR seed).
- Graph editing (WP-118 `class-graph-connect.test.tsx`): connecting with an existing property appends; removing one edge of a
  property with several classes on both sides asks which end to drop (D3). Existing connect tests pass.
- SHACL import (`ShaclProfileMapper`) does not read ontology domains: none.

## Tasks
1. `core/schemas/owl.py`: `domain`, `range` → `list[Ref] | None`, `multi=True` (registry, so the edit form shows a list input).
   `core/schemas/refs.py` (or the module that holds `Ref`): `as_refs(value)` helper.
2. Migration (`core/migrations/`): live `Resource.data` of ontology properties: a single reference becomes a one-entry list. Release
   snapshots are not touched (D1).
3. `OwlMapper`: a `rdfs:domain`/`rdfs:range` whose object is a blank node `owl:unionOf (A B …)` of named classes becomes the list;
   any other class expression stays an ignored axiom (`skip`). Several plain `rdfs:domain` statements mean intersection in RDFS and
   stay refused/reported as today. Report `union_domains`/`union_ranges` counts.
4. `PropertyCandidates.for_class` and `_describe` via `as_refs` (rank = best rank of any listed class); `RecordRdfWriter._ranges` first
   entry.
5. Frontend: property detail and table show the lists in plain words ("Applies to: Object, Sample"); the registry form gets the list
   input from the registry (`list-inputs.tsx`, nothing new if the generic multi ref input fits); `ontology-graph.ts`
   `relationWithout` removes one class from a list; `use-graph-edit.ts` + `graph-dialogs.tsx`: "use an existing relation" adds the
   two classes to its lists (D3).
6. `docs/import-formats.md § OWL ontology`: replace "at most one `rdfs:domain` and one `rdfs:range`" with the union rule; note that
   the ontology export (WP-047) writes a list of two or more as `owl:unionOf`. i18n de + en; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- Importing a property with `rdfs:domain [ owl:unionOf (ex:A ex:B) ]` stores `domain: [{ref: A}, {ref: B}]`; the report no longer
  counts it as an ignored axiom (test).
- After the migration every live ontology property has list-shaped `domain`/`range`; snapshots are unchanged (migration test).
- `…/candidates?class=B` offers a property whose domain is `[A, B]` (test; permission tests of the endpoint stay green).
- In the graph a property with domain `[A, B]` and range `[X]` draws two edges; connecting C → X with it adds C (RTL test).
- Removing the edge A → X of a property with domain `[A, B]`, range `[X]` removes only A (RTL + `ontology-graph.test.ts`).

## Tests required
pytest: `tests_ontology_import.py` (union domain/range, other class expressions still ignored), migration test (live rows changed,
snapshot untouched), `tests_property_candidates.py` (class in list, inherited, old snapshot shape), record export first-range case,
link rows for a two-class domain. vitest: `ontology-graph.test.ts`, `class-graph-connect.test.tsx` (append, remove one end),
property detail plain-words list.

## Out of scope
Inverse and equivalent properties (WP-133); value types (WP-124); the designer choosing among several ranges for a section
(WP-136/137: until then the first class is used); an ontology RDF export (WP-047).

## Review focus
Importer path: only blank nodes that are exactly an `owl:unionOf` of named IRIs are read (no nested expressions, no RDF lists of
literals, bounded length: the `MAX_LISTED`-style cap of 50 classes per list, longer → refused with a code). Migration reversible
(`reverse_code` turns one-entry lists back).

## Decisions
- D1: release snapshots. Recommendation: leave them as they are (ADR-0004 immutability) and read both shapes through `as_refs`;
  rewriting snapshots would change published content hashes and gains nothing.
- D2: `PropertyCandidates` output. Recommendation: keep `range` (first class; null for none) for today's designer and add `ranges`
  (all); generated client updated (`make api`). This is an API change, hence `+review`.
- D3: removing one edge when both lists have several classes (domain `[A, B]`, range `[X, Y]`, edge A → X). A union pair cannot
  express "all but A → X". Recommendation: the confirm dialog asks "Remove A from 'applies to'" or "Remove X from 'value'"; with
  only one class on one side it removes the other side's entry without asking, as today.

## Human steps
None.

## Result

## Review
