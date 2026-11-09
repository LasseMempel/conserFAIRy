# WP-027: Project modes, namespaces, concept scheme model, replacement references

Status: ready

Tier: strong   ·   Depends on: WP-012   ·   Size: M

## Goal
Projects carry their mode (`new`/`frozen`/`continued`/`reused`), an optional own namespace and a kept project URI; URIs are built per resource;
the concept scheme of a vocabulary project is validated by a Pydantic `ConceptScheme` model and can be read and written through the API;
`replaced_by` can point to an internal resource or an external URI. ADR-0020, ADR-0011, ADR-0016.

## Read first
`docs/adr/0020-*.md` (whole), `docs/adr/0011-*.md` § Decision, `docs/adr/0016-*.md` § Decision, `docs/adr/0018-*.md` (input rules);
`docs/domain-model.md` § Users and projects, § Resources and links, § Releases and deprecation, § Identifiers;
`backend/core/models/`, `backend/core/schemas/skos.py`, `core/schemas/registry.py`, `core/services/identifiers.py`, `core/services/resources.py`,
`core/services/links.py`, `core/api/resources.py`, `core/api/projects.py`; `docs/reference/pydantic-drafts/classes/ConceptScheme.py` (draft, remodel freely).

## Tasks
1. `Project.origin` choices `new`|`frozen`|`continued`|`reused` (default `new`); data migration `native` → `new`, `uploaded` → `frozen`. Replace every
   use of `Origin.NATIVE`/`Origin.UPLOADED` in the code. Origin is not writable through the project API.
2. `Project.namespace` and `Project.uri` (`TextField`, nullable). Input: `HttpUri`; `namespace` must end with `/` or `#`. Writable on project create
   and on project update, update by the owner only (`can_delete`), and only until the first release (`status=released`) → 409 afterwards.
   Changing `namespace` is also refused (409) once the project has resources with minted (non-URI) local ids, because their URIs would change.
   `ProjectOut` returns the stored values and the effective ones (decided 2026-11-09).
3. `UriBuilder`: `project_namespace(project)` = stored namespace or `BASE_URI + slug + "/"`; `project_uri(project)` = stored uri or the namespace without
   its trailing `/`/`#`; `resource_uri(resource)` = `local_id` if it is an absolute URI, else namespace + `local_id` (no branching on the mode).
   `ResourceService` mints notations for API creates in every editable mode; absolute-URI local ids come only from importers (`bulk_create`).
4. `ConceptScheme` Pydantic model in `core/schemas/skos.py` with `rdf_field` metadata (`title`, `description`, `license`, `creator`, `contributor`,
   `publisher`, `subject`, `seeAlso`, `comment`; `hasTopConcept` declared `derived=True`). Register it as `skos:ConceptScheme`
   (`GET /api/registry/skos:ConceptScheme`). Storage: `title`, `description`, `license` columns; all other fields in `Project.metadata`.
5. `core/services/schemes.py: ConceptSchemeService` with `get(project)`/`update(project, data)` (validated by the model, `revision` +1) and the
   derivation helpers `in_scheme` (all concepts) and `top_concepts` (concepts without `broader`, via `GraphService`) for later exports.
   API `GET/PUT /api/projects/{slug}/scheme` (vocabulary projects only, 404 otherwise; PUT needs `can_manage`, like project update; refused for `frozen`).
6. `Resource.replaced_by` becomes a JSONB reference (`{"ref": local_id}` | `{"uri": absolute URI}`, nullable); migration converts the FK.
   `deprecate` accepts this reference; `LinkBuilder` writes it as a `dcterms:isReplacedBy` link, so `GraphService.referrers` sees it
   (deleting a resource that replaces another one → 409). `ResourceOut.replaced_by` returns the reference.
7. Update `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- Migration: existing `native`/`uploaded` rows become `new`/`frozen`; existing `replaced_by` FKs become `{"ref"}` references.
- A resource with an absolute `local_id` keeps it as URI; a minted one uses the stored namespace, else `BASE_URI`; changing `BASE_URI` changes only the latter.
- `PUT …/scheme` with an invalid language map or an unknown field returns 422; a valid payload round-trips through `GET`.
- Deprecating with `{"uri": "https://example.org/x"}` stores a `dcterms:isReplacedBy` link with that `target_uri`.
- Permission tests for `GET/PUT …/scheme` (endpoint × actor × visibility, as in WP-010) and for `namespace` on project create.

## Tests required
Migration test, `UriBuilder` unit tests, model validation tests, scheme API permission matrix, deprecation link tests.

## Out of scope
Importers and the import dialog (WP-014, WP-015), the frozen write guard for resources (WP-013), foreign-element rules of reused ontologies (WP-015),
`owl:Ontology` header model (WP-015), scheme UI (WP-040), RDF export (WP-036), resolver (WP-038).

## Human steps
None.
