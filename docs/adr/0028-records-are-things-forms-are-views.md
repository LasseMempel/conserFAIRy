# ADR-0028: Records are things, forms are views

Status: accepted (2026-11-15, human; discussion 2026-11-14/15). Replaces the record tree of ADR-0003 (§ nesting rule) and
ADR-0022; ADR-0017 (structure blocks, conformance warns) and ADR-0008 (vocabulary links in the form) stay. Amended 2026-11-17
(human, Things 2 prepare): § 2, § 7, § 11, § 12 (marked *(2026-11-17)*). Amended 2026-11-26 (human, Q135): § 3, § 4, § 10, § 14
(marked *(2026-11-26)*): no relation modes; the page of the target class decides; the designer is a tree over the class forms.

## Context
Today a documentation project holds records of one class only, the form's root class. Everything else is nested inside that record's
JSON: an object documented in two reports exists twice, interventions have no address of their own, nothing can be picked, linked or
cited, and many interventions for one object can only be entered inside one report. The shape came from the KuR metadata scheme
(`kur:Dokumentation` → `P70_documents` → object, activities), which was never meant as the canonical architecture: it was prework for
the KuR ontology. Its lasting value is the shape information (obligation, input types, counts). `kur-shapes.ttl` is already one node
shape per class; the importer flattens it into one tree. ADR-0003 already meant `reference` to be "a separate Resource chosen from
existing ones with create new"; that part was never built.

## Decision
1. **Every instance is a record.** A record is a `Resource` of a documentation project; `type` = its class (any class the pinned form
   covers); it has its own address and its own page. Instances of **term classes** are vocabulary terms, never records (ADR-0029).
2. **Addresses** follow the vocabulary pattern: project namespace + `local_id`, where `local_id` = `<word>/<id>`.
   - *word*: a short naming area per class form (default: the class label as a URI-safe word, e.g. `object`; may be empty). It is not
     a statement about the class: a record keeps its address when its class changes. Editable until the first release that contains a
     record with it; afterwards only new records get a new word.
   - *id*: the value of the class form's **identifier field** (offered from the ontology's identifier properties, e.g.
     `dcterms:identifier`, CRM `P1_is_identified_by` → `E42_Identifier`, and their subproperties), normalised to URI-safe characters;
     without one, a generated UUID. Unique per project (word + id); a clash is refused with a hint.
   - While a record is in no release its address can be changed (with the identifier); afterwards a wrong address is fixed by a new
     record with the corrected address, the old one deprecated with `replaced_by` (ADR-0004), own links moved to the new one.
     Links from other projects are never changed: they keep pointing to the replaced record, whose `replaced_by` leads on.
   - *(2026-11-17)* The full URI is project namespace + word + id (`…/conserfairy/<slug>/object/A1`). A word changed in a newer form
     release names only records created after the re-pin; older records keep theirs (mixed words of one class in one project are
     accepted, no `owl:sameAs` between them: they are different things). What a record is comes from its class (`rdf:type`), so
     records of different form versions are found and combined by class and properties, never by word.
3. **A form is a set of class forms.** Per class: its fields (one property shape each: obligation, repeatable, input, vocabulary link,
   order, chapter), i.e. one SHACL node shape with `sh:targetClass`. Between class forms, each relation has a **mode**:
   - *part of*: no identity of its own (dimension, name, time span, measurement); stored inside the parent's data, as today;
   - *linked list*: own records created from the parent (interventions of an object); shown nested under the parent for entry and
     reading, the link set automatically, a table for bulk entry;
   - *pick existing*: own records chosen by search, or created once (factory, person, organisation).
   The relation may run either way (`inverse` step; the intervention `P31_has_modified` the object, listed at the object).
   *(2026-11-26: the three modes are replaced by two rules; nothing is chosen per relation.)*
   - **The target class decides.** A relation to a class that has its own class form (a page) links records of their own; a class
     without a page is a part, filled inside the parent's record (longer field paths, as *part of* today).
   - **Every relation to records works alike.** "+ add" (a new record, the link preset) and "+ link existing" are always offered;
     one or several comes from the field's count; the link is stored where the path's property starts (forward: in this record;
     an `inverse` step: in the target record, read back from the other end). An author can no longer forbid creating here.
4. **Any class form is a starting point.** "New intervention" shows only its fields and links (the object as a picker); opening the
   object shows its linked lists, where "+ add" opens only the intervention form with the link preset. A bundling class (KuR's
   `Dokumentation`, a report) is an ordinary class form, not required.
   *(2026-11-26: also a whole documentation: opening any record shows the records linked to it nested below, unfolding further;
   a record linked from several records is one record shown under each; a record met again on the same path is shown as a link.)*
5. **Links are stored once**: the reference in the record's data (`{ref}`/`{uri}`) and as `ResourceLink` rows (WP-042); the reverse
   direction is the same row read from the other end, named by the inverse property where the ontology has one (ADR-0029).
6. **Picking existing records** searches the project, then the organisation's projects (ADR-0026), then public documentation
   projects; a web address can always be entered by hand. Records are shown by their name (name properties of the ontology: `rdfs:label`,
   `skos:prefLabel`, `dcterms:title`, `schema:name`, `foaf:name`, CRM `P1` → `E41_Appellation`, `P102_has_title`, and subproperties of
   `rdfs:label`), else by class and key values (date, type, linked parent); search also matches identifier and address.
7. **Editing** is for members of the owning project (ADR-0005). Comment threads (ADR-0013) may target any `Resource`, records included.
   Links to another project's record or to a foreign address keep the target's name as it was when linked (`{uri, label}`, like term
   values, ADR-0008); a deleted or unreachable target shows that name *(2026-11-17: without a "no longer available" mark: the app does
   not guess whether an address ever existed)*. Other projects' links never block a delete and cause no warning; released records are
   deprecated, not deleted (ADR-0004).
8. **Validation per record** against its class form; structure errors block, conformance problems warn (ADR-0017). Counts of a linked
   list (e.g. at least one intervention) are conformance issues of the parent.
9. **Building a form from the ontology**: adding a class preselects its own properties (ticked, untick to drop); inherited CRM
   properties are offered collapsed (ADR-0029); properties whose value is a term class become term fields that ask for the vocabulary.
10. **SHACL** import and export work per class form (node shape per class); the KuR import maps each node shape to a class form and each
    `sh:node` link to a relation (mode *part of* unless the target class has an identifier or name property, then *pick existing*;
    repeatable activity links of a bundling class become *linked list*). *(2026-11-26: an `sh:node` to a class with its own node
    shape and an identifier or name property becomes a relation to records, else a part; the `cfy:nesting` annotation goes.)*
11. **The same thing elsewhere.** *(2026-11-17: no match suggestion before creating; every project describes the thing with its own
    data model.)* The default is an **own record** linked to the other one: *the same thing* (`owl:sameAs`) or, for cautious links, *describes the same thing, not checked*
    (`rdfs:seeAlso`). A field may also just hold a foreign address without an own record (`{uri}`, as today). The link is the linking
    project's own statement; the target record is never changed. Classes may differ (a sample here, an object there); the link dialog
    shows both classes before saving; links are never created automatically. *(2026-11-17: no chain of same-as links in the dialog;
    following chains belongs to the later triple store and reasoning.)*
12. **Same as on every entry, by kind**: records `owl:sameAs`/`rdfs:seeAlso`, vocabulary terms `skos:exactMatch`/`closeMatch`, classes
    and properties `owl:equivalentClass`/`owl:equivalentProperty` (imported, no longer ignored). *(2026-11-17)* Records show
    and edit theirs as a last section of the record form and page; terms, classes and properties keep their fields where they are.
    Every entry page has a read-only **"Connections"** section: the entries of projects the viewer may read that link to it, grouped
    by relation in plain words ("the same thing", "uses this term", "is a kind of this class"), each opening its page; it shows what
    linking makes visible.
13. **Derivation stays inside a project.** The app derives within one project (narrower from broader, the reverse side of a relation
    from its stored direction). Across projects nothing is merged in the database; merging same-as links and adding inferred
    statements happen only in the export on request ("with inferred statements", ADR-0029 § 6) or in the later Oxigraph read model.

14. *(2026-11-26)* **The form designer is a tree over the class forms.** The root is any class form (the bundling class gives the
    whole documentation); each relation to records is a line down to its target's page, so one class may appear in several places
    (one node, marked "also used under …"); a class already above on the same path is shown folded as a link. The page's fields
    belong to the class (an edit changes every place); count, obligation, direction, label, help and chapter belong to the line.
    Parts nest inside their page.

## Options considered
- *Deeper nesting in one document*: rejected; duplicates, no addresses, no reuse, no bulk entry across reports.
- *Flat records, every intervention names its object*: rejected; tedious and error-prone.
- *One class per form, links picked each time*: rejected; no bulk entry for one object.

## Consequences
- Domain model: records of several classes per documentation project; `Profile` holds class forms (fields per class, a mode per
  relation, word and identifier field per class) instead of one tree from `root_class`; today's profiles become one class form whose
  relations are all *part of*, so no second model exists next to the new one; record `local_id` = word/id; `ResourceLink` rows for
  records; `sameAs`/`seeAlso` on records; `equivalentClass`/`equivalentProperty` on ontology elements. The documentation project
  still pins one form release.
- PostgreSQL stays the primary store (ADR-0001, human 2026-11-15); a SPARQL/reasoning read model (Oxigraph) comes later, fed from releases.
- Existing records are demo and test data (human, 2026-11-15) and are reseeded; no migration. An RDF/CSV importer for legacy
  documentation ("fairify") is a later roadmap row.
- Export: records keep their addresses (instead of blank nodes); *part of* parts stay blank nodes until Q42 decides.
- Q41 is answered in the main (records with addresses, identifiers as addresses); the public resolver stays WP-038.
- Replaces WP-125 and WP-126 by new packages (class forms, relation modes, record pages, picker, linked lists, bulk table, KuR import).
