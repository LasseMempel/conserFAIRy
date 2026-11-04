# Product Context

## Vocabularies

### Core Functionality

1. **Term Import:** Import term lists from CSV/Excel files
2. **Data Table View:** Users can manipulate, extend, and export terms in a datatable
3. **Tree View:** Visualize term hierarchies when rows contain hierarchical information via skos:broader, skos:narrower relationships. Drag and Drop to edit hierarchy.
4. **Internal Vocabularies:** The app manages **internal** vocabularies created from scratch or imported - not external ones
5. **Custom Properties:** Extended SKOS terminology allows custom properties (even the metadata scheme for records is SKOS-based and can be processed the same way)

### Frankenvoc (Separate Feature)

- Fetches **external** vocabularies and displays them side-by-side -> Fetching from VZG Dante API (JSKOS Format) or TS4NFDI
- Splitted Treeview drag & drop to reorganize hierarchy and reuse concepts across schemes
- Documents "loaning" of concepts via **skos:match** properties -> ExactMatch per default
- Allows dragging branches/concepts from external vocabularies into internal ones
- Also to create a new vocabulary based on an existing one

---

## Commentaries (Core Feature)

- **URI-based Access:** Concept schemes, concepts, and commentaries are accessible by calling their URI and getting redirected to the app (using w3id for app routes)
- **Internal Users:** Can just comment on concepts or directly suggest changes to a concept including a comment: (Two specific types of comments?)
  - Changing position in hierarchy
  - Modifying label text
  - Editing definition text
  - etc.
  - Change-Suggestions via concept modifications in tree/table without writing rights -> Automatically treated as change suggestion with commentary field... Maybe also usable for users with writing rights with checkbox edit/suggest
  - nested comments on comments/change suggestions... Also nested change suggestions?
- **External Users:** Can contribute if the terminology is set to public or explicitly invited as reviewer to a private vocabulary, enabling the scientific community to share and develop common terminology for their domain
- **Web Annotation Ontology:** Used for commentaries
- Datamodel in JSON for work, but also LOD export as RDF