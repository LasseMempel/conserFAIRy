# WP-011: Resources, links and validation (with real-data spike)

Status: ready

Tier: strong   ·   Depends on: WP-010   ·   Size: L (split if needed: models/validation, then API)

## Goal
Concepts and concept schemes can be stored as `Resource` rows with validated JSON, links are tracked, and the model is proven with the real 1021-concept thesaurus. ADR-0001.

## Read first
`docs/domain-model.md` (Resource, ResourceLink, data format), `docs/adr/0001-*.md`, `plan/pydantic schemes/` (drafts: `Concept.py`, `ConceptScheme.py`, `dublinCore.py`), `plan/mappings/propertyMappings.json`, `fixtures/vocabularies/` (Human steps of WP-001).

## Tasks
0. Clean `plan/mappings/propertyMappings.json`: remove the obsolete entry `https://www.w3id.org/archlink/conserFAIRy/authentification` (auth data is never stored in RDF); keep the file a plain key → URI list for JSON → RDF conversion.
1. Models `Resource` and `ResourceLink` per the domain model; unique (project, local_id); indexes on (project, type) and `ResourceLink(target)`. Migration.
2. Pydantic models in `core/schemas/` for `skos:Concept` and `skos:ConceptScheme`, based on the drafts (drafts only: remodel freely if it is simpler; see ADR-0011/0012, no stored `inScheme`/`narrower`/`hasTopConcept`) but cleaned: no `sys.path` hacks, one consistent language-map convention (`prefLabel`, `definition`, `title`: `dict[lang, str]`; `altLabel`, `hiddenLabel`, notes: `dict[lang, list[str]]`), references as `{"ref": local_id}` or `{"uri": …}`, `notation` filled from `local_id`. A registry maps `Resource.type` → model.
3. `core/services/resources.py`: `ResourceService` (create/update/deprecate/delete) that validates `data`, extracts references into `ResourceLink` in one transaction, enforces: parent (`broader`) exists in the same project, no cycles, `inScheme` = the project's scheme. Delete is refused (409, with referrers listed) while links point to the resource.
4. API under `/api/projects/{slug}/resources`: list (filters `type`, `parent`, `q` on prefLabel; pagination), detail, create, update, deprecate, delete; plus `GET …/resources/tree` returning ids, labels and parent ids only (for tree views). Permissions via `ProjectPermissions` (view/edit).
5. Spike: management command `import_ttl_spike <slug> <file.ttl>` (rdflib) loads `fixtures/vocabularies/scheme.ttl` into a project. Record timings for `tree`, `list?q=` and a single write in `docs/spikes/wp-011.md`. URIs are minted in the dev base namespace and original URIs are ignored in the spike (import rules: ADR-0002). Mark the command as throwaway; the real importers are WP-013 and WP-024.

## Acceptance criteria
- All 1021 concepts load; `tree` responds in under 300 ms locally, `list?q=` in under 200 ms (record actual numbers; if worse, say what is slow).
- Round trip: load → read via API → data equals input (labels, altLabels, notation, broader).
- Cycle, missing parent, wrong project and invalid language-map shape are rejected with clear error messages.
- `ResourceLink` rows exactly match references in `data` after create, update and delete (property-based or table-driven test).
- Permission tests for every endpoint (viewer/contributor cannot write; editor can).

## Tests required
Validation unit tests, service tests (transactions, link consistency), API permission tests, spike timing notes.

## Out of scope
CSV import (WP-013), annotations, releases, ontology types, URI building (WP-012), any UI.

## Human steps
Place `scheme.ttl` in `fixtures/vocabularies/`. Look at the spike numbers; if they are bad, stop before WP-013 and revisit ADR-0001.
