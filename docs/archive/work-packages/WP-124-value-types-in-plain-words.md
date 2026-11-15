# WP-124: Value types in plain words

Status: done

Tier: strong   ·   Depends on: WP-114, WP-132, WP-146   ·   Size: M (one commit series)

## Goal
"New property" asks "What is entered here?" in plain words and stores an object or datatype property with the matching range, so
everyday users model plain values (text, number, date, yes/no) and relations without OWL words or XSD addresses. Created from a class,
the property applies to that class (more classes can be added, WP-132). A class can be marked "Its entries are terms from a
vocabulary" (ADR-0029 § 4).

## Read first
`docs/design/ui-glossary.md § Vocabularies (tier 2) and ontologies (tier 3)`; `docs/adr/0023-plain-language-first.md` § Decision;
`frontend/src/components/resources/resource-detail.tsx` (`NewEntry`); `frontend/src/components/resources/edit/resource-form.tsx`;
`frontend/src/components/resources/edit/registry-form.tsx`; `frontend/src/lib/resource-form.ts`;
`backend/core/services/property_candidates.py` (`PropertyCandidates.value_kind`); `backend/core/services/resources.py`
(`ResourceService.update`); `docs/adr/0029-cidoc-crm-reference-model.md` § 4.

## Seams
- Form designer: a property created here reaches `PropertyCandidates` through a release; every offered value type maps to a field kind
  and datatype that `ProfileField` accepts and `scalar_schema` renders as the right input (backend test per value type:
  range → `value_kind`/`datatype` → valid `ProfileField` → JSON Schema type).
- Class graph (`lib/ontology-graph.ts`): a new relation (object property with domain and range) appears as an edge; existing
  `ontology-graph.test.ts` case extended with a property created through the new form.
- Resource API: the form sends `type` and `range` (a list since WP-132) as `{uri}` (XSD) or `{ref}` (class). Changing the stored
  type (value ↔ relation) uses the optional `type` on update from WP-146; a released property gets its 409 code there and the UI
  offers "replace by a new property" (D4). This package changes no endpoint.
- Term class checkbox: writes `subClassOf` `crm:E55_Type` (ontology builds on CRM, `Project.imports`) or `skos:Concept`; the class tree
  and graph show the external superclass as today (WP-121 later); test.
- Editing an existing property (`useChangeResource`, `updated_at`): the value type is shown and changed through the same choice; 409 as today.

## Tasks
1. `lib/value-types.ts` (new): one table of value types: id, i18n key, stored `type` (`owl:DatatypeProperty`/`owl:ObjectProperty`) and
   range (XSD IRI, `skos:Concept`, or "pick a class"); `valueTypeOf(resource)` reads it back (unknown range → "other", shown with its
   technical value in `TechnicalDetails`).
2. `components/ontology/value-type-choice.tsx` (new): "What is entered here?" as a `ChoiceGroup`: text, whole number, decimal number,
   date, yes/no, web address, a term from a vocabulary, another thing (D1). "Term" asks for a term class (only classes marked as term
   classes, "any term", or create one on the spot, D2); "another thing" for a class (class picker of `ref-input.tsx`).
3. New property (`NewEntry` → `ResourceForm`): the choice comes first and replaces the raw type switch and the range input; the
   registry form keeps label, definition and the rest. "Applies to" is preset when the form is opened from a class (task 4) and takes
   more classes (list input of WP-132, D3).
4. Class detail panel: secondary action "Add property" opens the new-property form with the class as domain (the page's primary
   button stays "New class").
5. Property detail and table: the value type in plain words ("Value: date", "Value: a term from Material"); the OWL type and the XSD
   address only in `TechnicalDetails`. Changing the value type: free before the first release, also between value and relation,
   through WP-146's `type` on update (D4); released: the 409 code shows "replace by a new property".
6. Class edit form and detail: checkbox "Its entries are terms from a vocabulary" (ADR-0029 § 4), shown as "Entries: terms from a
   vocabulary"; unticking removes that superclass.
7. `PropertyCandidates.VALUE_KIND_BY_RANGE`: add the offered XSD ranges that are missing (`boolean` → text + `xsd:boolean`, checkbox
   allowed) so the designer suggests the right input.
8. Glossary rows (value types, term class), i18n de + en; tier-3 screen, but no IRIs in the choice (test);
   `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- An editor creates "weight" as "decimal number" on class "Sausage" → stored `owl:DatatypeProperty`, domain Sausage, range `xsd:decimal` (test).
- Class "Material" ticked as term class in an ontology built on CRM → `subClassOf crm:E55_Type`; without CRM → `skos:Concept` (test).
- "material" as "a term from a vocabulary", term class "Material" → `owl:ObjectProperty` with that range; "any term" → range
  `skos:Concept` or `crm:E55_Type` by the same rule (test).
- A property in no release changes from "text" to "another thing" in the form (type and range change); for a released one the form
  offers "replace by a new property" (RTL tests against the mocked WP-146 responses).
- "made by" as "another thing", class "Factory" → object property; the graph shows the edge (test).
- The detail panel says "Value: date"; `xsd:date` appears only after opening "Technical details" (test).
- Each offered value type, after a release, becomes a designer field whose JSON Schema type fits (backend test).

## Tests required
vitest + RTL: choice per value type, preset domain from a class, "every kind of thing", read-back of an imported property with an
unknown range, term-class checkbox, no IRIs in the choice, value type change and its 409. pytest: `tests_property_candidates.py`
mapping per offered range.

## Out of scope
Year, date and time, multilingual text (D1 → WP-131); units and measurements (Q103); uncertain dates (Q104); storing lists for
"applies to"/"value" (WP-132); the `type` change on update (WP-146); graph "+ value" (WP-128); designer changes (WP-136, WP-137).

## Decisions
- D1 (Q102), decided (human, 2026-11-14): now text, whole number, decimal number, date, yes/no, web address (+ term, another
  thing); year, date and time and multilingual text follow end to end in WP-131 (record form, validator, RDF writer; a text field may
  hold a language map, domain model change there).
- D2 (Q107), decided (human, 2026-11-15, ADR-0029 § 4): the value of a term property is a term class (subclass of `crm:E55_Type` or
  `skos:Concept`, set by one checkbox on the class) or "any term"; the vocabulary is chosen in the form (ADR-0008).
- D3 (Q105), decided (human, 2026-11-15, ADR-0029 § 5): "applies to" and "value" take several classes (union); storage in WP-132.
- D4, decided (human, 2026-11-15): the value type may change freely, also between value and relation, while the property is in no
  release; afterwards "replace by a new property" (deprecate + `replaced_by`), which the upgrade check reports to forms.
- D5 (2026-11-15, batch Foundation prepare): split the API part (`type` on update) into WP-146 (`strong+review`, S), so this package
  touches no endpoint and is `strong`. Decided (human, 2026-11-15).

## Human steps
None.

## Result
Done 2026-11-15. `lib/value-types.ts` (table, read-back, term classes), `components/ontology/value-type-choice.tsx` (choice, term and
class pickers, new kind of term), `value-summary.tsx` (detail and table), `edit/entry-form.tsx` (the former inner form, with a
`Shape` for own header inputs), `edit/shaped-forms.tsx` (`PropertyForm`, `ClassForm`), `resources/replace-property.tsx` (D4),
`hooks/use-term-classes.ts`. The table's "Kind" and "Range" columns became "Value"; the unused `resources.objectProperty`,
`datatypeProperty`, `kind`, `domain`, `rangeColumn` keys were removed. Backend: `boolean` named in `VALUE_KIND_BY_RANGE` (it already
mapped to text + `xsd:boolean`), test per offered range. Tests: `value-types.test.ts`, `value-type-choice.test.tsx`, graph case in
`ontology-graph.test.ts`, `tests_property_candidates.py`. Open: Q108 (term classes across built-on ontologies); the class picker of
"another thing" still accepts a typed web address, like the range input it replaces.

