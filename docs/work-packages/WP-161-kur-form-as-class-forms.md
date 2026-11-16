# WP-161: KuR form as class forms

Status: done

Tier: cheap   ·   Depends on: WP-142, WP-137   ·   Size: S (one commit series)

## Goal
The seeded KuR form is several class forms with relation modes (ADR-0028 § 10): things with an identifier or name (object, sample,
device, person) are their own class forms, picked or listed; parts without identity stay *part of*; the demo data and the example
project are reseeded to match (Q109). Split from WP-142.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 10; `docs/work-packages/WP-142-shacl-per-class-form.md` § Tasks 1 (format);
`fixtures/build/README.md`; `fixtures/build/build.py` (`emit`, rootShape line ~353); `fixtures/build/kur-mapping.csv` (header);
`fixtures/examples/README.md`; `backend/core/management/commands/seed_profile.py`, `seed_example.py`.

## Seams
- `make demo` and `core/tests_demo.py` (counts of class forms and records).
- Tests that read `kur-shapes.ttl` (field counts change): find them with `grep -l kur-shapes backend/core/tests*.py`.
- Frontend fixtures generated from the KuR form (`src/test/fixtures/record-schemas.json`, `core/tests_record_fixture.py`): regenerate.

## Tasks
1. `kur-mapping.csv`: a `mode` column (`part`, `list`, `pick`) on node rows; filled by the ADR-0028 § 10 rules, the human's choices of
   D1 written in; a new field row "Gerätetyp" under Untersuchungsgerät (`P2_has_type`, term field, no binding until Q118).
2. `build.py`: one root node shape per class form row, `cfy:defaultShape`, `cfy:nesting` on relations to other root shapes, back
   references for lists; sort shapes and property shapes before serialising (Q114, reproducible output).
3. Regenerate `kur-ontologie.ttl` and `kur-shapes.ttl`; `git diff` shows only the intended changes.
4. Example project (`fixtures/examples/kur-example.json`) and demo records follow the class forms; `make db-reset && make demo` runs clean.
5. Q114 to `docs/archive/decided-questions.md`; `fixtures/build/README.md`, `docs/STATUS.md` (Seeds line), `CHANGELOG.md`.

## Acceptance criteria
- Two runs of `build.py` give byte-identical files.
- `make demo` seeds a KuR form whose class forms include Dokumentation (default), Objekt (pick existing), Erhaltungsmaßnahme
  (linked list of Dokumentation), and records of each.
- `tests_demo.py` and the record fixture test pass with the new counts.

## Tests required
Updated `tests_demo.py`; regenerated frontend fixture; no new tests for the generator (fixture tooling, README).

## Out of scope
Importer and exporter changes (WP-142); editing the thesaurus or the CRM files (never).

## Decisions
- D1: Which KuR classes become own class forms and with which mode. **Recommendation:** pick existing: Objekt, Probe,
  Untersuchungsgerät, persons/organisations; linked list from Dokumentation (the bundling class, ADR-0028 § 10): Eingriff, Erhaltungsmaßnahme, Untersuchung, Probennahme,
  Monitoring, Zustandserfassung; part of: measurements (Höhe, Breite, Tiefe, Durchmesser, Masse), numbers (Weitere Objektnummer,
  Kennzeichnungsnummer), Zustand, Schaden, Materialeinsatz, Arbeitsaufwand, Datensatzerstellung/-änderung. Dokumentation stays the
  default class form (bundling, ADR-0028 § 4).

- Approved by the human 2026-11-16 ("Go!", all as recommended). D1 confirmed with the human's rule: a class gets its own class form (and page) when it has enough properties to be worth
  one; *pick existing* for things that exist once (Objekt, Probe, Untersuchungsgerät, persons, organisations), *linked list* for
  events that can occur more than once, *part of* for values and terms without identity. Added (human, 2026-11-16):
  Untersuchungsgerät gets a type field (`crm:P2_has_type`, term field) to refer to standardised device types; new mapping row
  (not in the scheme, so it uses `verpflichtend` = optional); its vocabulary stays open (Q118), meanwhile a typed web address or
  free text is accepted (ADR-0021).

## Human steps
Reset the dev database after this package (`make db-reset && make demo`).

## Result
Done 2026-11-16. Twelve pages (class forms) as in D1, with these readings, each a consequence of D1 and ADR-0028 § 10:
- Persons and organisations had no node rows (they were text-or-address fields), so the ontology gets `kur:Person` ⊑ `crm:E21_Person`
  and `kur:Einrichtung` ⊑ `crm:E74_Group`, each with a mandatory name field; the 13 `E21`/`E74` fields reference them. *Schöpfer:in*
  (`E39_Actor`, often unknown or historical) stays a text-or-address field.
- Untersuchungsgerät gets a name field (*Gerätebezeichnung*), since a picked record needs a name (ADR-0028 § 6, § 10). The type
  field is text-or-address, not a term field: a term field without binding does not survive SHACL (Q120).
- Eingriff is a linked list of the Erhaltungsmaßnahme (its parent in the mapping, `crm:P9_consists_of`), not of the Dokumentation.
- Classes D1 does not name (Gefährdungsbewertung, Erhaltungskonzept, Konservatorische Bedingungen, Umgangsempfehlungen,
  Lagerungsphase, Messung, physical condition) stay parts. Back references of lists are optional (any page is a starting point,
  ADR-0028 § 4).
- New columns besides `mode`: `kennung` (identifier field of a page) and `wort` (address word); objects, samples, examinations,
  interventions, condition assessments and documentation records are addressed by their identifier, the rest by a UUID.
- Outside the seeds: `seed_example` reads `page` and `key`; the RDF writer exports an int in a decimal field as a valid decimal
  (AUDIT-1, which inline parts had hidden; roadmap row 076 narrowed); the `docs/demo.md` walkthrough follows the pages.

