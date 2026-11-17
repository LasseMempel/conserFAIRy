# WP-158: Class form settings in the designer

Status: done

Tier: strong +review   ·   Depends on: WP-136, WP-137   ·   Size: M (one commit series)

## Goal
Each class form has a settings panel in the designer: its word (required, ADR-0028 § 2, Q117), its identifier field (offered from
the fields on identifier properties, WP-137 `role`), and a default vocabulary per term class that every term field of that class
uses unless it has its own (ADR-0029 § 4). Chapters and parts get plain names in the designer. Split from WP-136.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 2; `docs/adr/0029-cidoc-crm-reference-model.md` § Decision 4;
`docs/domain-model.md` § Profiles and records (the **Class form** paragraph and the `target_class`/`bindings` lines of Field config);
`backend/core/schemas/profiles.py` (`ClassFormIn`, `VocabularyDefault`); `backend/core/services/profile_schema.py` (`_ui`);
`frontend/src/lib/forms-draft.ts`; `frontend/src/components/profile-editor/binding-editor.tsx`; `docs/design/ui-glossary.md`.

## Seams
- `ui:bindings` of a term field: record form term picker and the binding check (`sources/bindings.py`) read the effective bindings;
  `tests_profile_schema.py`, `tests_sources.py` (default used, own bindings win).
- `identifier_field` → record addresses (`RecordAddress`, fixed at creation, WP-148): changing it changes only new records;
  `tests_record_classes.py`.
- Word edits: refused once a release contains a record with it is WP-141; until then the designer may change it (D3);
  `class-forms-designer.test.tsx`.
- `ConnectionService` already counts `vocabulary_defaults` as connections (no change); `tests_projects.py` stays green.

## Tasks
1. Domain model: `target_class` also on `concept` fields (the term class of the value), set by the designer from the candidate's range
   (WP-136) and by the SHACL importer from `sh:class` (D1). `ClassFormIn` validates it as IRI.
2. Effective bindings: `ProfileSchemaBuilder` writes `ui:bindings` = the field's own bindings, else the class form's
   `vocabulary_defaults` entry for its `target_class`; the binding check uses the same helper (one function, `record_forms.py`).
3. Designer: `ClassFormSettings` panel per class form tab: word (`a-z 0-9 -`, 1–40, not `new`, unique; errors from the server's
   codes), identifier field (select of the class form's single text fields whose path starts at a property with role `identifier`,
   else any single text field; "none = generated number"), vocabulary defaults (one row per term class used by its fields, binding
   editor reused).
4. Plain words: groups are "chapters", inline sections "parts" in designer and glossary (de: "Kapitel", "Teil"); no key renames in data.
5. i18n de + en; tier-1 no-technical-text test of the panel.
6. `docs/STATUS.md` (Profiles and Form designer lines), `CHANGELOG.md`.

## Acceptance criteria
- A term field without own bindings uses its class form's default for its term class; with own bindings it keeps them.
- The identifier field select lists `Inventory number` (a `dcterms:identifier` field) first; saving it makes the next new record's
  address `<word>/<number>`.
- An empty word, `new` or a taken word shows the server's message next to the input; the save does not leave the designer.
- The designer says "chapter" and "part", never "group" or "section".

## Tests required
pytest: effective bindings in UI schema and binding check (default, own wins, other term class unaffected), `target_class` on
concept fields accepted and validated; vitest: settings panel (word errors, identifier options, defaults editor), plain words.

## Out of scope
Word changes after a release (WP-141); new fields (WP-136); SHACL writing of defaults (WP-142 writes what is stored).

## Review focus
The changed `PUT …/profile` body (`target_class` on concept fields): validation as IRI, no change to who may write.

## Decisions
- D1: How a term field knows its term class. **Recommendation: `target_class` also for `concept` fields** (domain model line, no new
  field). Alternative: look the range up in the data model at use time (no stored value, but every reader needs the release chain).
- D2: Identifier field without a field on an identifier property. **Recommendation: allow any single text field**, identifier
  properties listed first (small forms have no `dcterms:identifier`).
- D3: Word editable in the designer until WP-141 adds the release rule. **Recommendation: yes**, existing addresses never change
  (fixed at creation), only new records use the new word.

- Approved by the human 2026-11-16 ("Go!", all as recommended).
- Task 4 wording (human, 2026-11-16, asked during implementation because "form part" already named class forms): inline
  sections → "part"/"Teil", groups → "chapter"/"Kapitel", class forms → "page"/"Seite" ("Pages of the form", "Add a page").

## Human steps
none

## Result
Backend: `effective_fields` (`record_forms.py`) used by `FormView.of` (record schemas, validator, re-pin fit) and the profile
schema endpoint; SHACL import keeps `sh:class` of a term field as its `target_class` (step class dropped, as for references), the
writer writes it back. Frontend: `ClassFormSettings` (word, identifier field, defaults), `FormsDraft.withSettings`/`termClasses`/
`identifierOptions`, `lib/record-keys.ts` (mirror of `ProfileTree` keys), `codedItems` in `api-errors.ts`, term fields get
`target_class` from the candidate's term range. Not done: a hint in the field settings that a term field uses the page default.
Open: Q120 (term fields without bindings and the defaults are lost in a SHACL round trip). No new dependency, no seed change.

## Review
2026-11-16, Claude Opus 5.5 (batch review Things 1, diff `reviewed..HEAD`).
- Scope, criteria: effective bindings in UI schema and binding check (`tests_profile_schema.py`, `tests_sources.py`), identifier
  address (`tests_record_classes.py`), word errors, identifier options, defaults, plain words and no technical text
  (`class-form-settings.test.tsx`). Strings checked in `en.json`: "group" only as a verb.
- Review focus: `target_class` on concept fields is `HttpUri` in `ProfileField` (IRI check, length limit); who may write
  `PUT …/profile` is unchanged (`core/api/profiles.py` only feeds `effective_fields` to the schema builder).
- Seams looked at: `effective_fields` (readers: `FormView.of` → record schemas, validator, re-pin fit; profile schema endpoint;
  not the SHACL writer, see Q120), `identifier_field` (server check `profile.identifier_field_unknown`, `RecordAddress.build` at
  creation only), `lib/record-keys.ts` vs. `ProfileTree._assign_keys` (same sort and key rules). Saves carry the base revision
  (`copy.revision`, ADR-0024).
- Finding 1 (fixed): `frontend/src/lib/forms-draft.ts:89` `withDraft` kept `identifier_field` as it was when the fields changed.
  Removing the identifier field made the next save fail (`profile.identifier_field_unknown`, shown only in the page-wide alert). A
  change that shifts record keys (`name~2` → `name` after removing the other `name`) left the identifier on a key that no longer
  exists, or on a different field. Fix: `FormsDraft.keptIdentifier` moves it to its field's new key, or clears it when the field is
  gone; test `frontend/src/lib/forms-draft.test.ts` (fails on the old code).
- Note (open, Q122): default vocabularies of term classes no field uses any more stay stored and cannot be removed in the panel.
- Verdict: **pass** (after the fix).
