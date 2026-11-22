# Seed build

`build.py` generates the KuR ontology and the KuR shapes from the KuR mapping table. Generator and mapping follow the app (Q109): change
them so the profile fits the current profile and record model, then regenerate; never edit the outputs by hand. `scheme.ttl` and
`conceptsData.csv` are the original KuR metadata scheme (owner: the human) and stay as they are.

```sh
cd fixtures/build
python3 build.py kur-mapping.csv ../seeds/kur-ontologie.ttl ../seeds/kur-shapes.ttl
```

- `kur-mapping.csv`: one row per group, node or field of the KuR metadata scheme, with CIDOC CRM paths (syntax in the docstring of `build.py`).
- Pages (class forms, ADR-0028 § 3, WP-161): `mode` on node rows is `part` (a section inside its parent), `list` (own records,
  listed under the parent page; the child's back reference is generated) or `pick` (own records, picked); the node without parent and
  mode is the default page. Each page is a `cfy:rootShape` named by its class (ADR-0031 § 3); records get notations (ADR-0031), the
  `kennung` column is not read (kept for the CSV identity question, Q139). A `Verweis` field to a page's class becomes a relation (*pick existing*).
- Two runs give byte-identical files (blank nodes are named in creation order, Q114): after a regeneration `git diff` shows only
  what the mapping changed.
- `scheme.ttl`: the original KuR metadata scheme (SKOS); its `ocmp:JYGNTK` gives the obligation level per notation
  (Pflicht, bedingte Pflicht, empfohlen, optional → `cfy:mandatory|conditional|recommended|optional`). Rows not in the scheme use `verpflichtend`.
- `conceptsData.csv`: the scheme table (owner: the human); its `type` column (JSON) gives the input type per notation (WP-069):
  `date` (must be `wertart = Datum`), `checkbox` Ja/Nein → `xsd:boolean` + `dash:BooleanSelectEditor`, `radio` → choice field whose
  options are IRIs in the shapes namespace with `rdfs:label` de + en (English labels: `OPTION_EN` in `build.py`). Unknown types stop the build.
- `kur-bindings.csv`: vocabulary bindings per field notation (scheme, branch roots, `any`/`leaf`, manual entry) → `cfy:binding`.
- `beispiel-datensatz.ttl`: an invented example record for testing ontology, mapping and shapes (record export, WP-025).

Only `rdflib` is needed (e.g. `../../backend/.venv/bin/python build.py …`). The script is fixture tooling, not part of the app (formatted with the backend's ruff config, not linted, not tested).
