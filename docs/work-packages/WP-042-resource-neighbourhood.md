# WP-042: The neighbourhood of any entry (graph endpoint)

Status: review   <!-- ready set by the human 2026-11-26 ("yes") -->

Tier: strong+review   ·   Depends on: WP-024   ·   Size: M (one commit series; estimate ~250 production + ~300 test lines)
<!-- +review: a new endpoint (AGENTS.md § Security-sensitive areas). -->

## Goal
One endpoint returns the graph around one entry of a project by one rule for every kind (records, terms, classes, properties):
nodes are entries, lines are every stored link whose value is an entry or an address (`ResourceLink` rows: relations, term values,
matches, `sameAs`/`seeAlso`, `broader`, `subClassOf` …), in both directions. Things in other projects or on the web are outer
nodes. The documentation graph (WP-231) draws it; a vocabulary graph (backlog) would be a switch on top of it.
Split at Prepare 2026-11-26 (human: "042 on one graph rule for any resource, split at Prepare"): this package is the server, WP-231 the screen.

## Read first
`docs/adr/0015-graph-queries.md` § Decision; `docs/adr/0028-records-are-things-forms-are-views.md` § 12;
`backend/core/services/graph.py` (`GraphService.incoming`, `referrers`); `backend/core/services/entry_connections.py`
(`ConnectionsService.registry_names`, `_property_labels`, `_entry`); `backend/core/services/record_names.py` (`RecordNames`);
`backend/core/api/records.py` and `backend/core/api/resources.py` (the `connections` endpoints: authorization pattern);
`backend/core/models/resources.py` (`ResourceLink`).

## Seams
- `ConnectionsService` (WP-140): its property names and labels move into one shared helper used by both; `core/tests_connections*.py`
  stay green unchanged.
- `RecordNames` (names of records from their project's pinned release): read only, `core/tests_record_names.py`.
- Visibility: outer nodes come only from `ProjectPermissions.visible_projects(user)`; a target in a project the viewer cannot read
  (made private after the link was written) is an address node without a name. Test.
- No write path: the endpoint reads committed rows; a concurrent write changes the next answer only (no lock, no ETag).
- `core/tests_permissions_sweep.py` covers the new path operation automatically (minimal request): check it passes.
- API schema grows → `make api-check`; the generated client is used first by WP-231.

## Tasks
1. `GraphService.neighbourhood(project, start, depth, cap)`: rings around `start` over `ResourceLink` rows in both directions
   (outgoing rows of the ring's sources, incoming rows whose target is in the ring), one query per ring, `depth` ≤ 2, at most `cap`
   nodes (default 150, nearest first, `truncated` when cut). Only active entries of the project are expanded; outer targets (another
   project's entry or an unresolved `target_uri`) are nodes but never expanded. Deprecated entries are left out (as in lists, WP-141).
   An inverse row (`inverse=True`, WP-155) is one line target → source, never doubled with its forward partner.
2. Node shape: `id` (local id for own entries, the URI for outer ones), `name` (records: `RecordNames`; others: their label in the
   viewer's language map as stored, `_label`), `kind` (`record` | `term` | `class` | `property` | `address`), `outside` (bool),
   for readable outer entries `slug` and `local_id` (to link their page). Line shape: `source`, `target`, `property`, `inverse`,
   `name` (built-in property name for the UI to translate) and `label` (ontology label) from the shared helper of the Seams.
3. `GET /api/projects/{slug}/graph?id=<local id>&depth=1|2` (`auth=None`): readable project, else 404 (private projects to
   non-members as everywhere); unknown or deprecated start entry 404. Schemas in `core/schemas/graph.py`.
4. Shared helper: `PropertyNames` (registry names + ontology labels from visible projects) out of `ConnectionsService`; both use it.
5. pytest `core/tests_neighbourhood.py`: a documentation project with records linked to each other, to terms of a public vocabulary
   and to a web address: depth 1 and 2, both directions (a record linked *to* the start appears: where-used), outer nodes not
   expanded, cap and `truncated`, deprecated left out, an inverse row once, a term node reachable from records, a vocabulary entry as
   start (same rule: `broader` lines); a target in a project made private shows as address without name; endpoint allowed
   (anonymous on a public project, member on a private one) and denied (non-member on a private project: 404).
6. `docs/STATUS.md` (new line under Backend: the graph rule), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- For a record, the answer holds the records and terms it links to and the records that link to it, with the relation's name.
- The same endpoint gives a term's `broader` neighbours in a vocabulary project.
- A non-member of a private project gets 404; outer entries of unreadable projects carry no name.

## Tests required
As in Task 5.

## Out of scope
The screen (WP-231). Plain values (leaves): WP-231 reads them from the existing record/entry read. Parts inside a record (things
without their own page) are not nodes: their links count as the record's own (ADR-0028 amended; batch "Forms without relation
modes" may change how parts are stored, not this rule). Links of other projects' entries to an outer node (that is the entry's own
"Connections", WP-140). Search across records (the records list `q` exists).

## Review focus
No name or existence of an entry in an unreadable project leaks (outer nodes, counts, `truncated`); query count per ring is constant
(no N+1 for names: `RecordNames` per pinned release, labels in one query).

## Decisions
See WP-231 D1–D3 (asked together); nothing open for the server alone.

## Human steps
None.

## Result
`GET /api/projects/{slug}/graph?id=&depth=1|2` (`entry_graph`, `core/api/graph.py`, schemas `core/schemas/graph.py`) →
`NeighbourhoodService` (`core/services/neighbourhood.py`) → `GraphService.neighbourhood` (ring walk `_Rings` in `graph.py`: per ring
one query for the rows, one for new entries, one for readability). Nodes keyed by local id (own) or URI (outer); lines in statement
direction, a forward row wins over its inverse partner. Incoming rows count only from active entries of `visible_projects`, also
from other projects (where-used: they are outer nodes, never expanded); an entry of an unreadable project is its address only (no
name, no slug), also when deprecated (no status leak). Not in the task text, needed for the acceptance criterion "terms it links
to": term values are unresolved `{uri}` rows (WP-155 D8), so `entries_at` names an address node by the one readable active entry
with that URI (kept URIs by local id, conserFAIRy URIs in their defining project; own project first; several readable copies stay
an address), one query. Shared helpers `PropertyNames` and `EntryNames` (record names per pinned release, kind) live in
`entry_connections.py`, so the existing `RecordNames` monkeypatch test stays unchanged. Unknown and deprecated starts: 404
`resource.not_found` (existing code, no new i18n). `graph.py` is at 292 lines (limit 300): the next addition splits it first.
Tests: `core/tests_neighbourhood.py` (16); targeted pytest (neighbourhood, entry connections, permissions sweep, tree, inverses,
link inheritance, sources, ontology import, resources service), ruff, `make api-check` (client regenerated), frontend typecheck,
lint, format pass. No test deleted or rewritten, no seed change, no new dependency.

## Review
