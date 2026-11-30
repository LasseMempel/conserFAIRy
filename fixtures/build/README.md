# Seed build

`build.py` generates the KuR ontology and the KuR shapes from the KuR mapping table. Generator and mapping follow the app (Q109): change
them so the profile fits the current profile and record model, then regenerate; never edit the outputs by hand. `scheme.ttl` and
`conceptsData.csv` are the original KuR metadata scheme (owner: the human) and stay as they are.

```sh
cd fixtures/build
python3 build.py kur-mapping.csv ../seeds/kur-ontologie.ttl ../seeds/kur-shapes.ttl
```

- `kur-mapping.csv`: one row per group, node or field of the KuR metadata scheme, with CIDOC CRM paths (syntax in the docstring of `build.py`).
- `kur-relations.csv` (WP-182): one row per own KuR relation property (`kur_property`, labels de/en, `cidoc_property_super`
  `crm:`/`crmsci:`, optional definition). Every hop between two KuR classes, every reference to a page and every single-step CRM field
  uses one; the patterns of ADR-0029 § 8 (names, identifiers, measurements, time spans) stay CRM paths. Domain and range are
  collected from the paths that use the property (one class or `owl:unionOf`), so they cannot drift from the form; a `kur:` property
  in a path without a row here (or a field row with `kur_property`) and an unused row stop the build. `kur:ansprechperson` and
  `kur:hatArbeitsaufwand` have no CRM superproperty on purpose (human, 2026-11-17).
- Pages (class forms, ADR-0028 § 3, WP-161): `mode` on node rows is `part` (a section inside its parent), `list` (own records,
  listed under the parent page; the child's back reference is generated) or `pick` (own records, picked); the node without parent and
  mode is the hub, the object (`kur:Objekt`, WP-182). No page is a start page (WP-172); `sh:order` on the root shapes gives the page
order: the hub first, then the pages in table order. The ontology is event-based (event → object, as
  CRM: production, receipt, assessments, interventions, samplings …), the form object-centred: the object's lists and sections walk
  the step backwards. A class may be a linked list under several parents: one node row per parent, each with its own property
  (`kur:Untersuchung` under the object and under the sample). Each page is a `cfy:rootShape` named by its class (ADR-0031 § 3); records get notations (ADR-0031), the
  `kennung` column is not read (kept for the CSV identity question, Q139). A `Verweis` field to a page's class becomes a relation to records.
  Where a link is stored follows from the path's direction (WP-227): forward in this record, inverse in the linked records (no `cfy:nesting`).
- Two runs give byte-identical files (blank nodes are named in creation order, Q114): after a regeneration `git diff` shows only
  what the mapping changed.
- `scheme.ttl`: the original KuR metadata scheme (SKOS); its `ocmp:JYGNTK` gives the obligation level per notation
  (Pflicht, bedingte Pflicht, empfohlen, optional → `cfy:mandatory|conditional|recommended|optional`). Rows not in the scheme use `verpflichtend`.
- `conceptsData.csv`: the scheme table (owner: the human); its `type` column (JSON) gives the input type per notation (WP-069):
  `date` (must be `wertart = Datum`), `checkbox` Ja/Nein → `xsd:boolean` + `dash:BooleanSelectEditor`, `radio` → choice field whose
  options are IRIs in the shapes namespace with `rdfs:label` de + en (English labels: `OPTION_EN` in `build.py`). Unknown types stop the build.
- `kur-bindings.csv`: vocabulary bindings per field notation (scheme, branch roots, `any`/`leaf`, manual entry) → `cfy:binding`.

Only `rdflib` is needed (e.g. `../../backend/.venv/bin/python build.py …`). The script is fixture tooling, not part of the app (formatted with the backend's ruff config, not linted, not tested).
