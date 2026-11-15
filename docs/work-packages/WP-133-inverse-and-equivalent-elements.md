# WP-133: Inverse and equivalent elements

Status: done

Tier: strong+review   ·   Depends on: WP-132   ·   Size: M (one commit series)

## Goal
Properties can name their inverse (`owl:inverseOf`), and classes and properties their equivalents (`owl:equivalentClass`,
`owl:equivalentProperty`). The importer keeps these statements instead of ignoring them (CRM states 286 `owl:inverseOf`), and the
editor shows and edits them in plain words ("reverse name", "same as").

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 6; `docs/adr/0028-records-are-things-forms-are-views.md` § Decision 12–13;
`docs/domain-model.md § Resource data format (JSONB)` (the same-as and `inverseOf` lines); `backend/core/schemas/owl.py`;
`backend/core/services/importers/owl.py` (`AXIOMS`, `REFERENCE_FIELDS`, `skip`); `backend/core/services/graph.py` (incoming links);
`frontend/src/components/resources/resource-detail.tsx`; `docs/design/ui-glossary.md § Vocabularies (tier 2) and ontologies (tier 3)`.

## Seams
- `LinkBuilder`: the new reference fields produce `owl:inverseOf`/`owl:equivalent*` link rows like `subPropertyOf`; a `{uri}` to a
  CRM property resolves to the CRM project when connected (test with two projects).
- Reverse side read from the same row (ADR-0029 § 6): property P with `inverseOf Q`, and Q without the statement, shows
  "reverse of P" through `GraphService` incoming links (test); a file that states both directions keeps both (CRM).
- Deleting a property that another one names as inverse or equivalent: `ResourceService.delete` already blocks on own referrers
  (409 `resource.referenced`); test that it does for `inverseOf`.
- Release snapshots and `PropertyCandidates`: new keys are carried, not read (candidates unchanged; WP-137 uses inverses later).
- Class graph (`lib/ontology-graph.ts`): a pair of inverse properties draws one edge (D2); test with the CRM pair P1/P1i in a fixture.
- Edition import diff: the newly kept statements make a re-import of an ontology seeded **before** this package show every CRM
  property as changed; not a problem because CRM is seeded after (WP-120 D1); KuR states none (checked: 0 occurrences).

## Tasks
1. `core/schemas/owl.py`: `OwlProperty.inverseOf: Ref | None`, `OwlProperty.equivalentProperty: list[Ref] | None`,
   `OwlClass.equivalentClass: list[Ref] | None` (registry fields, `rdfs`/`owl` group, `visible=True`).
2. `OwlMapper`: remove `owl:inverseOf`, `owl:equivalentClass`, `owl:equivalentProperty` from `AXIOMS`; add them to
   `REFERENCE_FIELDS`; a blank-node object (class expression) stays an ignored axiom via `skip`; an `inverseOf` naming a class or a
   non-property is refused with a code (`owl.inverse_not_property`); more than one `inverseOf` per property is refused
   (`owl.inverse_several`, D3).
3. `GraphService`: `inverse_of(resource)` = own `inverseOf` target, else the property whose `inverseOf` points here (one query, existing
   incoming-link pattern).
4. Property detail: "Reverse name: identifies" (label of the inverse, link to it); edit form: "Reverse name" picks an existing
   property or creates one with swapped "applies to"/"value" and `inverseOf` pointing back (D1). Class and property detail: "Same as"
   list in plain words (clickable: entry in the app opens it, else the web address in `TechnicalDetails`); edit form list input.
5. `lib/ontology-graph.ts`: one edge per inverse pair, labelled "is identified by / identifies" (D2).
6. Glossary rows ("reverse name", "same as" for classes and properties); `docs/import-formats.md § OWL ontology` (kept statements);
   i18n de + en; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- Importing CRM-style `P1i owl:inverseOf P1` stores `inverseOf: {ref: P1}` on P1i; `owl:inverseOf` is no longer in `ignored_axioms`
  (test).
- `equivalentClass ex:B` and `equivalentProperty ex:q` are stored as lists; a blank-node `owl:equivalentClass [ owl:unionOf … ]` is
  still counted as ignored (test).
- In an editable ontology, setting "reverse name" on "made by" (domain Sausage, range Factory) by creating "made" stores a new
  property with domain Factory, range Sausage, `inverseOf made by`; "made by" shows "Reverse name: made" (RTL + pytest).
- Deleting "made by" while "made" names it refuses with 409 `resource.referenced` (test).
- The graph draws P1/P1i as one edge with both labels (test).

## Tests required
pytest: `tests_ontology_import.py` (three statements kept, refusals, blank nodes ignored), `GraphService.inverse_of` both directions,
`LinkBuilder` rows, delete blocked. vitest: detail "Reverse name" and "Same as", reverse-name creation from the edit form, graph
pair edge in `ontology-graph.test.ts`.

## Out of scope
Using inverses in forms or records (WP-137, ADR-0028 § 5); "Same as" panel with incoming links from other projects and `sameAs`
on records (WP-140); export with inferred statements (WP-143); `owl:sameAs` between individuals.

## Review focus
Importer path: kept statements only between named IRIs; refusals coded (ADR-0027). The reverse-name creation is a second write: both
writes in one request or the first rolled back if the second fails (no half pair), and the second respects the base version of the
first property (ADR-0024).

## Decisions
- D1: "reverse name" in the editor. Decided (human, 2026-11-15, as recommended): a real second property (OWL needs an IRI for the reverse direction), created from
  the edit form with swapped lists; `inverseOf` stored on the new one only (stored once; the other side reads it via task 3). One
  request: the existing resource create endpoint is called once for the new property; the original is not written. No new endpoint.
- D2: graph for inverse pairs. Decided (human, 2026-11-15, as recommended): one edge, labels "forward / reverse", drawn in the direction of the property that does
  not carry `inverseOf` (CRM: both carry it → the one whose code sorts first, `P1` before `P1i`).
- D3: several `owl:inverseOf` on one property. Decided (human, 2026-11-15, as recommended): refuse (the domain model has one reference); none of the seeds has it.

## Human steps
None.

## Result
- Backend: fields in `core/schemas/owl.py`; importer `_inverse` (refusals coded); `GraphService.inverse_of`; `ResourceOut.inverse`
  (filled only by `GET …/resources/item`, other responses send `null`). Tests: `tests_ontology_import.py` (kept, blank nodes, refusals),
  `tests_inverses.py` (both directions, CRM pair, project boundary, connected CRM project, delete blocked, API create + permissions).
- Frontend: `edit/reverse-name-input.tsx` (via `FieldContext.reverse`), detail line for a reverse side stored elsewhere,
  `inversePairs` in `lib/ontology-graph.ts`. Tests: `reverse-name.test.tsx`, `ontology-graph.test.ts`.
- "Same as" uses the generic field display: an entry of the project opens it, a web address is a safe external link (not in
  `TechnicalDetails`; the address is the visible text).
- Removing a pair edge in the graph edits only the forward property (its domain/range), as for any relation edge.

## Review
2026-11-15, Claude Opus 5.5 (batch review Foundation). Verdict: **pass**.
- Importer: `inverseOf` kept only for a named IRI (blank node → ignored via `skip`), several → `owl.inverse_several`, a typed non-property → `owl.inverse_not_property`; equivalences go through the generic reference mapping, blank nodes stay ignored.
- Reverse-name creation is one create request; the edited property is not written, so no half pair and no base-version question (ADR-0024). `useCreateResource` invalidates the project's resource queries, so the detail's `inverse` refreshes.
- `GraphService.inverse_of` stays inside the project; `GET …/resources/item` keeps the project visibility check (`_project`).
- Seams looked at: `LinkBuilder` rows, `ResourceService.delete` (409 test), `inversePairs`/`OntologyGraphBuilder.index`, `use-reuse.ts` field kinds.
- Finding (left open): removing a pair edge edits only the forward property and leaves the reverse one hidden → Q112.
- Finding (left open): a property switched to a value (WP-146) keeps `inverseOf` → Q111.
