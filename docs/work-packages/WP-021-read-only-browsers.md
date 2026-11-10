# WP-021: Read-only browsers for vocabularies and ontologies

Status: ready

Tier: cheap   ·   Depends on: WP-020, WP-018   ·   Size: M

## Goal
On a vocabulary project page users browse concepts as a table and as a tree, see the concept scheme, and open a concept in a detail panel;
on an ontology project page they browse the class tree and the property list with the same detail panel. Nothing is editable yet.

## Read first
`docs/adr/0012-concept-property-registry-and-vocabulary-ui.md` § Decision (Table view, Languages, Views); `docs/adr/0011-*.md` § Decision;
`docs/adr/0020-*.md` § Foreign elements in ontologies; `docs/domain-model.md` § Resource data format; WP-020 (shared `components/values/`);
`backend/core/api/resources.py` (`resource_tree`, `list_resources`), `backend/core/schemas/registry.py`.

## Tasks
1. **Backend:** `GET …/resources/tree?type=` (default `skos:Concept`): uses the hierarchy field the registry declares for the type
   (`broader`, `subClassOf`, `subPropertyOf`) through `GraphService`; ETag includes the type. Unknown or non-hierarchical type → 422. `make api`.
2. **Vocabulary tab "Concepts"** (`components/vocabulary/`): view switch table | tree (remembered per project in browser storage, try/catch).
   - Table: server-paginated `list_resources` (`type`, `q`, `limit`/`offset`), fixed default columns notation, prefLabel, broader (label of
     the parent), definition, status; language switch over `Project.languages`; missing values in grey italics with the fallback language (`LangText`).
   - Tree: one `tree` request, nodes collapsed, children rendered on expand only; search box filters to matching nodes plus their ancestors;
     deprecated concepts marked.
3. **Vocabulary tab "Scheme"**: read-only `GET …/scheme` (title, description, license via `ExternalLink`, creators, top concept count).
4. **Ontology tabs "Classes" and "Properties"**: class tree (task 1 with `owl:Class`), property list (type object/datatype, domain, range as
   labels when internal, else URI); badges for deprecated and, in `reused` projects, foreign (read-only) elements; `owl:imports` on the overview.
5. **Detail panel** (`components/resources/resource-detail.tsx`, shadcn `sheet`): opened by clicking a row or node, selection in the URL
   (`?item=<local_id>`); shows URI (copy), notation, all `data` keys with the registry's labels and grouping, references as links to the item in
   the same project or `ExternalLink`, `replaced_by`, status. Derived `narrower` list from the tree data. Unknown keys shown with their raw name.
6. i18n de + en.

## Acceptance criteria
- Seed thesaurus (1024 concepts): tree first paint < 1 s locally, table pages with `q` filter; detail panel of a depth-12 concept shows its broader chain via the tree data.
- KuR ontology: 30 classes as a tree, 41 properties with domain/range.
- `?item=` in the URL reopens the panel after reload.
- Viewer and anonymous user (public project) can browse; private project for a non-member → not-found page.

## Tests required
Backend: tree by type (concept, class), 422 for an unknown type, ETag differs per type, permission (private → 404, public anonymous → 200).
Vitest: table paging and language fallback, tree expand/filter, detail panel rendering of refs/URIs/unknown keys, view switch storage failure.

## Out of scope
Editing of any kind, column picker and second language column (WP-032), routed concept view (WP-035), sunburst (WP-034), profile and record tabs, virtualization of large trees (Phase 6).

## Decisions (2026-11-10, Q37)
The class tree stays (`subClassOf` is the backbone of ontologies like CIDOC; WP-022 reuses it). One tree request, render on expand.
Fixed default columns now; extending, sorting and filtering the table with many properties is Q38 / WP-032.

## Human steps
None.
