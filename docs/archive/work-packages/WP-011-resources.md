# WP-011: Resources, links and validation (with real-data spike)

Status: done

Tier: strong   ·   Depends on: WP-010   ·   Size: L (split if needed: models/validation, then API)

## Goal
Concepts and concept schemes can be stored as `Resource` rows with validated JSON, links are tracked, and the model is proven with the real 1021-concept thesaurus. ADR-0001, ADR-0015, ADR-0016.

## Read first
`docs/domain-model.md` § Resources and links, § Resource data format, § Graph queries, § Field type conventions; `docs/adr/0015-*.md`, `docs/adr/0016-*.md`, `docs/adr/0018-*.md` (input rules); `docs/reference/pydantic-drafts/` (drafts), `fixtures/seeds/README.md`. Look up IRIs in `docs/reference/propertyMappings.json` only when needed.

## Tasks
1. Models `Resource` and `ResourceLink` per the domain model (`local_id`, `type`, `property`, `target_uri` are `TextField`; `local_id` nullable, unique (project, local_id) ignoring nulls; `issues` JSONB). Indexes per ADR-0015. Migration.
2. `core/schemas/fields.py`: shared field types (`LangMap`, `LangListMap`, `SafeText`, `HttpUri`, `Ref`) per ADR-0018, and the `rdf_field(...)` metadata helper (ADR-0016).
   Pydantic models in `core/schemas/` for `skos:Concept` and `skos:ConceptScheme`, based on the drafts (remodel freely; no stored `inScheme`/`narrower`/`hasTopConcept`, ADR-0011): `prefLabel`, `definition`: `dict[lang, str]`; `altLabel`, `hiddenLabel`, notes: `dict[lang, list[str]]`; `broader`, `related`, `*Match` as references; `creator`, `source`, `seeAlso` (present in the seed thesaurus). `PropertyRegistry` is introspected from the models; a type → model map lives in the same module.
3. `core/services/graph.py: GraphService` exactly as in ADR-0015. `core/services/resources.py: ResourceService` (create/update/deprecate/delete) validates `data`, rewrites `ResourceLink` rows in the same transaction, increments `Project.revision`, enforces: parent (`broader`) exists in the same project, no cycles (`GraphService.would_create_cycle`). Delete is refused (409, with referrers from `GraphService.referrers`) while links point to the resource.
4. API under `/api/projects/{slug}/resources`: list (filters `type`, `parent`, `q` on prefLabel; pagination), detail, create, update, deprecate, delete; plus `GET …/resources/tree` returning ids, labels and parent ids only (`GraphService.project_tree`, ETag = `revision`); `GET /api/registry/{type}`. Permissions via `ProjectPermissions` (view/edit).
5. Spike: management command `import_ttl_spike <slug> <file.ttl>` (rdflib) loads `fixtures/seeds/conservationthesaurus.ttl` into a project; a second run loads a synthetic 50 000-concept tree (generated in the test, not committed). Record timings for `tree`, `list?q=` and a single write in `docs/archive/spikes/wp-011.md`. Original URIs are kept as `local_id` (uploaded style, ADR-0002). Mark the command as throwaway; the real importer is WP-014.

## Acceptance criteria
- All 1024 concepts load; the 50 000 tree loads; `tree` responds in under 300 ms locally, `list?q=` in under 200 ms (record actual numbers for both sizes; if worse, say what is slow).
- Round trip: load → read via API → data equals input (labels, altLabels, definition, creator, source, broader).
- Cycle, missing parent, wrong project and invalid language-map shape are rejected with clear error messages.
- `ResourceLink` rows exactly match references in `data` after create, update and delete (property-based or table-driven test).
- Permission tests for every endpoint (viewer/contributor cannot write; editor can).

## Tests required
Validation unit tests, service tests (transactions, link consistency), API permission tests, spike timing notes.

## Out of scope
Uploaded-project import rules (WP-014), annotations, releases (WP-013), ontology types (WP-015), URI building (WP-012), any UI.

## Human steps
Look at the spike numbers; if they are bad, stop before WP-013 and revisit ADR-0015.
