# ADR-0015: Graph queries — adjacency list + recursive CTEs in one GraphService

Status: accepted (2026-11-06); amends ADR-0001 ("no graph queries in SQL")

## Context
Hierarchies (`broader`), ontology `subClassOf`/`subPropertyOf`, record references and "where used" lookups need graph traversal.
Expected scale: up to ~50 000 resources per project, ~500 000 links in total, a few concurrent editors. A research app, not a graph database.

## Options
| Option | Reads | Writes / moves | Fit |
|---|---|---|---|
| A. Adjacency list (`ResourceLink`) + PostgreSQL recursive CTE | ancestors/descendants of one node in ms with indexes | a move is one row update | simple, already in the model, works for polyhierarchy later |
| B. Materialized path / `ltree` | very fast subtree reads | a move rewrites the whole subtree; breaks with polyhierarchy | rejected |
| C. Closure table | fastest reads | O(subtree × depth) rows per move, extra table to keep consistent | rejected (complexity, consistency bugs) |
| D. Oxigraph/SPARQL as primary | flexible | second store to keep in sync | only as a later read model (ADR-0001) |

## Decision
- **Source of truth for edges is `ResourceLink`** (`source`, `property`, `target` FK nullable, `target_uri`). It is rewritten from `Resource.data`
  in the same transaction as every write. `target` is set when the reference resolves to a Resource in the app. `target_uri` holds the absolute URI
  for `{"uri"}` references and for targets whose local id is a URI (uploaded/imported); it stays empty for internal links to native resources,
  whose URI is derived from `BASE_URI` (ADR-0002: no stored platform URIs). Lookups by a platform URI resolve it to (slug, local id) first.
- **All traversals live in one class `core/services/graph.py: GraphService`.** No other module walks links. Methods:
  `ancestors(resource, property)`, `descendants(resource, property, depth=None)`, `would_create_cycle(child, new_parent, property)`,
  `children(resource, property)`, `referrers(resource | uri)`, `project_tree(project, property)`.
- Single-node traversals (`ancestors`, `descendants`, cycle check) use a **recursive CTE** with a depth limit (default 50) and parameters only
  (no string-built SQL). This is the only place where raw SQL is allowed.
- **Whole-tree reads** (`project_tree`) load the adjacency list of one project in a single query (`id, local_id, parent_id, label in requested lang`)
  and assemble the tree in Python. 50 000 rows is a few MB and well under 300 ms.
- Indexes: `ResourceLink(target)`, `ResourceLink(target_uri)`, `ResourceLink(source, property)`, `Resource(project, type)`.
- **HTTP caching instead of an application cache:** `Project.revision` (integer, incremented on every resource write) is the ETag for tree and list
  endpoints. No Redis, no in-process cache in the MVP.
- Arbitrary pattern queries ("all records using concept X with material Y") are not built in SQL; they wait for the optional Oxigraph read model.

## Consequences
- WP-011 implements `GraphService` and measures it with `fixtures/seeds/conservationthesaurus.ttl` and a synthetic 50 000-concept tree.
- Polyhierarchy (backlog) needs no schema change: several `broader` links per concept, the CTE already handles DAGs.
- If measured numbers miss the targets, add a closure table behind the same `GraphService` interface; callers do not change.
