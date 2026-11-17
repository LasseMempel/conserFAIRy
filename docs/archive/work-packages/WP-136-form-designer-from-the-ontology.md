# WP-136: Form designer from the ontology

Status: done

Tier: strong   ·   Depends on: WP-134, WP-137, WP-156   ·   Size: M (one commit series)

## Goal
Building a class form starts from the ontology: a new class form opens with its own properties listed and ticked (untick to drop),
CRM properties behind "More from CIDOC CRM", reverse relations offered, a relation with several value classes asks which one, and a
term-class value becomes a term field that asks for the vocabulary (ADR-0028 § 9, ADR-0029 § 3–5). Replaces WP-125/126.
Split from the roadmap row: class-form settings (word, identifier field, vocabulary defaults, plain chapter words) are WP-158;
"make our own based on this" is WP-159 (D1).

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 9; `docs/adr/0029-cidoc-crm-reference-model.md` § Decision 3–4;
`docs/work-packages/WP-137-property-candidates-across-built-on-releases.md` § Tasks 4–6 (response fields);
`frontend/src/components/profile-editor/add-field-dialog.tsx`; `frontend/src/lib/forms-draft.ts` (`addForm`);
`frontend/src/lib/profile-draft.ts` (`AddChoice`); `frontend/src/hooks/use-profile.ts` (`usePropertyCandidates`);
`docs/design/ui-glossary.md` (designer words).

## Seams
- `FormsDraft.addForm` (designer "add class form", *linked list* target added by `RelationMode`): both get the preselection;
  `class-forms-designer.test.tsx`.
- `ProfileDraft` add path (value property at once, relation asks section/term): `add-field-dialog.test.tsx`.
- Saved fields with an inverse step (`{property, inverse: true}`): record schema and validator already read them (WP-024);
  `tests_profile_schema.py` gets one inverse-field case if none exists.
- No endpoint change (WP-137 changed the response), so no `make api-check` beyond the regenerated client of 137.

## Tasks
1. Split `add-field-dialog.tsx` (209 lines, over the component limit with the new steps) in a separate commit: candidate list,
   relation step, dialog shell.
2. `CandidateList` groups by `source`: "From <data model>" (ticked by default when a class form is new), "More from <built-on title>"
   collapsed per source, "Reverse relations" (`reverse=true`, collapsed); search box over labels; plain words only (no addresses,
   CRM codes in `TechnicalDetails`).
3. New class form (designer and *linked list* target): the dialog opens in "pick fields" mode with the own properties ticked;
   "Add n fields" adds them in candidate order; empty selection allowed.
4. Relation with several `ranges`: a choice of value class (plain labels); a term class (`term: true`) → term field with the
   binding editor opened; else section (*part of*) as today. A reverse relation adds a field with `inverse: true`, titled with
   `reverse_label`.
5. A hint under CRM groups: "Own fields of your data model fit better" (ADR-0029 § 3), no action yet (WP-159).
6. i18n de + en, glossary rows for "reverse relation" and "more from …"; tier-1 no-technical-text test for the dialog.
7. `docs/STATUS.md` (Form designer line), `CHANGELOG.md`.

## Acceptance criteria
- Adding a class form of a KuR class shows its own properties ticked; "More from CIDOC CRM" is collapsed and lists `P45 consists of`
  by label; "Add" saves the ticked ones as fields.
- A relation whose value classes are a term class and a normal class asks which; picking the term class opens the vocabulary choice.
- A reverse relation saved and reloaded keeps `inverse: true` and its reverse label.
- No IRIs, CURIEs or CRM codes in the dialog's visible text.

## Tests required
vitest: preselection on a new class form, grouping and collapse by source, several ranges, term range → binding editor, reverse
field, no-technical-text; pytest only if the inverse-field schema case is missing.

## Out of scope
Creating subproperties in the ontology (WP-159); word, identifier field, vocabulary defaults, chapter words (WP-158); backend changes.

## Decisions
- D1: "make our own based on this" writes a subproperty into the **ontology** project, which the form cannot use until a new data
  model release and an upgrade of the form (WP-130 chain). **Recommendation: own row WP-159 after Things 2** (cross-project write,
  needs the release chain); 136 only shows the hint. Alternative: a link that opens the ontology editor with the new subproperty
  prefilled (navigation only), which 136 could do in about 40 lines.
- D2: Tier. The roadmap row says `strong+review`; split this way 136 touches no security path and no endpoint. **Recommendation:
  `strong`** (AGENTS.md: the tier follows the paths).

- Approved by the human 2026-11-16 ("Go!", all as recommended). D1: "make our own based on this" is WP-159 after Things 2; 136 shows only the hint. D2: tier `strong`.

## Human steps
none

## Result
Done 2026-11-16. Split commit first, then the feature. Notes for later packages:
- Ticked by default = own data model, stated for the class itself (`source.own && !inherited`); own properties reached through a
  more general class or without a domain are listed in the same group but unticked.
- Bulk add ("Add n fields") cannot ask per relation: a relation with a term class becomes a term field, else a section of the first
  value class; the field settings change the mode afterwards. Reverse relations are offered unticked.
- The linked-list target gets its class form at once (with the back reference); the pick dialog then adds fields to it, so
  cancelling keeps the empty class form. "Add a form part for …" ("pick existing") adds the class form only on "Add n fields".
- Seeds: no change.
