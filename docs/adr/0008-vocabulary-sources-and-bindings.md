# ADR-0008: Vocabulary values in records — sources and bindings

Status: accepted (2026-11-04, revised 2026-11-05); adapters beyond `internal` are phased (see roadmap)

## Decision
- **Value shape.** A vocabulary-typed field always stores a URI plus a label snapshot: `{"uri": "…", "label": {"de": "…", "en": "…"}}`.
  The value is source-agnostic: it may point to a native concept, an uploaded concept, or any external URI (Getty, DANTE, Wikidata, GND, ...).
  The snapshot keeps records readable when the source is unreachable or an uploaded dump was deleted. Manually typed URIs without a
  resolvable label are marked `unverified`.
- **Remote means remote.** Vocabularies offered by DANTE, Getty, Wikidata and similar services are never stored as dumps. The backend
  queries them live and may cache responses briefly (TTL, size-limited, disposable) for latency and short outages. During an outage the
  picker for that source is unavailable; manual URI entry still works and existing records are unaffected.
- **Uploaded dumps** exist only for vocabularies without a usable remote API. They are `frozen` vocabulary projects (read-only, ADR-0020), may be
  deleted by their owner, and are served by the `internal` adapter. Deletion is refused while a binding references the project (the
  response lists the references); values in records stay valid because they carry URI and label.
- **Bindings.** The ontology only says that a property takes a concept (`crm:P2_has_type`, `crm:P45_consists_of`, ...); which sources, schemes
  and branches apply is application-level and never part of the ontology.
  - The **profile** (structure, frozen per release) carries *default* bindings per field; the shipped KuR profile gets them from `cfy:binding` in its SHACL file (ADR-0019).
  - A **documentation project** may override the bindings of any field at any time (`Project.binding_overrides`) without a new profile release.
    Effective binding = override if present, else profile default. Changing bindings never invalidates existing values: values outside the
    current binding are reported as warnings by validation, not rejected.
  - A binding is a list of `{source, scheme, roots[], select: "leaf"|"any", allow_manual}`.
  - The project settings page has a **vocabulary overview** next to the field configuration: all effective sources and schemes with kind
    (internal native/uploaded, JSKOS, SPARQL), license, reachability, and the fields that use them. Bindings are edited there.
- **KuR standard columns map to the profile.** `Verpflichtungsgrad` → obligation (profile only, ADR-0010) (mandatory, conditional, recommended, optional),
  `Wiederholbar` → repeatable, `Feldwert` → value kind (text, URI, text/URI), `unit` → unit options, `type` → widget, `tree` → a small
  internal vocabulary used as a binding, `Vokabularempfehlung` → default binding of the shipped KuR profile (community information,
  not model content). The KuR terminology itself stays an exchange format (CSV/SKOS), not the ontology.
- **Source registry** (`VocabularySource`): kinds `internal` (vocabulary project of the app), `jskos` (DANTE and other JSKOS APIs),
  `sparql` (Getty AAT/TGN/ULAN; per-endpoint query preset). Later adapters (Wikidata, GND, TS4NFDI) follow the same interface.
- **Adapter interface** (one class per kind, backend only): `search(q, scheme, roots, lang, limit)`, `roots()`/`children(uri)`, `ancestors(uri)`,
  `get(uri)`; each returns normalized `ConceptRef {uri, labels, notation, scheme, has_children, license?}`. Adapters declare capabilities (for example
  `branch_search`); without it the backend filters results through `ancestors`.
- **Security.** The frontend never calls external services. The backend calls only registered sources, with caching, timeouts and rate limits.
  Only admins register sources in the MVP (prevents SSRF and arbitrary outbound requests). Presets: DANTE, Getty.
- **Value display.** Fields show the label as the main text; the URI appears on hover (tooltip) with copy and open actions. Unverified URIs show the URI itself with an "unverified" marker.
- **Picker.** One `VocabularyPicker` component: debounced search, lazy-loading tree, path display, restricted to the binding's roots,
  fallback "enter URI" with syntax check.
- **Export/validation.** RDF stores the URI as value (`crm:P2_has_type <uri>`), optionally with `rdfs:label`. SHACL can only check
  that the value is an IRI for external sources; membership in a vocabulary is checked at entry time through the source.
- **Rights.** Sources show their license and attribution text in the overview and exports (ADR-0009).

## Phasing
1. `internal` adapter (native and uploaded projects) + manual URI entry (MVP).
2. `jskos` adapter (DANTE), shared with Frankenvok; then `sparql` adapter for Getty with a latency spike.
3. Uploaded dumps via the RDF importer (WP-014).

## Consequences
- Frankenvok and the picker share adapters; build them once.
- The project settings need a bindings editor and the vocabulary overview (WP-064).
- Pinned reproducibility of records does not depend on live sources, because values carry URI and label.
