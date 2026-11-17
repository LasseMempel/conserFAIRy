# ADR-0030: One CSV table for documentation records

Status: accepted (2026-11-17, human; discussion 2026-11-17). Builds on ADR-0028 (records, class forms, relation modes) and ADR-0017.

## Context
Legacy documentation (databases, spreadsheets) is flat: one table, often an export of joined tables where an object repeats once per
intervention. Mapping languages for CSV → RDF (TARQL: one SPARQL CONSTRUCT per row; RML/YARRRML; W3C CSV on the Web with `aboutUrl`/
`propertyUrl` templates) are made for developers. conserFAIRy stores records relationally (ADR-0001) and only exports RDF, and the
pinned form already says which classes and properties a documentation uses. Arches (CIDOC CRM based) offers a template downloaded from
the resource model. The interactive bulk-entry table first planned as WP-138 is dropped (human, 2026-11-17).

## Decision
1. **One table, many records.** A documentation project imports one CSV file; one file can fill the records of every class form of
   the pinned form release. A row describes one or more connected things.
2. **Columns are fields of class forms**, named `<word>: <field label>` (the class form's word, the field's label in the profile's
   language; parts and nested steps joined with ` › `, e.g. `object: Dimensions › Height`). The importer also accepts the label in any
   language the profile has. Unknown columns are reported and ignored.
3. **Identity by identifier.** Rows that share the value of a class form's identifier field describe the same record (as a joined
   export repeats the object per intervention). Its other cells must agree; a conflicting value is an error of that cell. A class form
   without identifier field is matched by its name (WP-139 name keys) within the file; otherwise each row makes a new record.
4. **Relations follow the form's modes** (ADR-0028 § 3): columns of a *linked list* class form make child records linked to the row's
   parent record; columns of a *pick existing* class form make or find that record (by identifier, else name; in the project first)
   and link it; *part of* fields are columns of the parent's class form.
5. **Several values without separators**: one value per cell; more values come in further columns with the same header, or in an
   extra row with the same identifier and only that cell filled. No separator or escape character exists.
6. **Values**: dates ISO 8601, numbers with `.`; terms by preferred or alternative label, notation or address, looked up in the
   field's bindings; an unmatched cell is kept as free text with a warning (ADR-0021). Structure errors refuse the row's records,
   conformance problems are stored as warnings (ADR-0017).
7. **Dry run first**: the report gives the records to create per class form, errors and warnings per row and column; then import or
   cancel. Existing addresses are skipped unless "update existing" is chosen. No network access while parsing (ADR-0018).
8. **Template and export in the same format**: "Download empty table" generates the header row from the pinned form; the record export
   writes the same columns, so a round trip can be checked in a spreadsheet.
9. **Later**: a mapping screen assigns the user's own column names to form fields (the template is the identity mapping), and a
   CSV on the Web metadata file may be written next to the export for standard tools.

## Options considered
- *TARQL / RML / CSVW mappings written by users*: rejected; needs SPARQL or mapping-language skills.
- *One CSV per class form, joined by identifiers* (relational): rejected as the default; legacy exports are usually one table. May come
  later as a zip of several files in the same column format.
- *A separator (`|`, as the vocabulary CSV of ADR-0007) for several values*: rejected for records; values like titles and notes contain
  any character, repeated columns need no escaping.
- *Interactive editable table* (WP-138 as first drafted): rejected (human, 2026-11-17): too much work for the gain; the CSV covers bulk entry.

## Consequences
- Roadmap: a batch "Documentation CSV" (WP-041 template and export, WP-138 importer API with dry run, WP-164 upload and report,
  WP-165 column mapping); WP-145 keeps only the RDF importer.
- No domain model change: the importer writes ordinary records through `RecordService` (one transaction per import, project lock).
