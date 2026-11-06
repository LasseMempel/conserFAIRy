# WP-012: Notation generator and URI builder

Status: ready

Tier: cheap   ·   Depends on: WP-011   ·   Size: S

## Goal
The server generates collision-free concept notations and builds URIs from one configurable base. ADR-0002.

## Read first
`docs/adr/0002-uri-policy.md` § Decision, `docs/domain-model.md` § Identifiers, `backend/djangoproject/settings.py`.

## Tasks
1. Setting `BASE_URI` from env (required in production; development default `http://127.0.0.1:8000/id/`), normalized to end with `/`.
2. `core/services/identifiers.py`: class `NotationGenerator` (alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, length 6, injectable random source) with `generate(project)` returning a notation not yet used in that project (retry on collision, fail after a fixed number of attempts); `validate(notation)` for user-edited values (same alphabet and length; imports reuse existing notations and pass `allow_legacy=True` to accept other values that are unique and URI-safe).
3. Class `UriBuilder`: `project_namespace(project)` (`BASE_URI + slug + "/"` for native projects; uploaded projects have no generated namespace), `resource_uri(resource)` (records: `local_id` is a UUID). `annotation_uri` is added with WP-050.
4. Wire into `ResourceService.create`: missing `local_id` → generated; given `local_id` → validated and checked for uniqueness. Expose the URI in API responses (`uri` field, computed, not stored).
5. `LinkBuilder` (`core/services/links.py`) fills `ResourceLink.target_uri` for `{"ref"}` links of native projects with `UriBuilder.resource_uri`
   (WP-011 leaves it empty when the local id is not an absolute URI); add a data migration or management command that backfills existing links.
6. `local_id` is chosen at creation only (generated or user-supplied in the create form) and is immutable afterwards: update requests that change it return 409. No extra database field is needed.

## Acceptance criteria
- Generated notations match the alphabet and length; 10 000 generations in one project are unique; forced collisions retry.
- Changing `BASE_URI` changes returned URIs without touching the database.
- Resources of an uploaded project return their stored full original URI; `UriBuilder` never rewrites them.
- Changing the `local_id` of an existing resource returns 409.

## Tests required
Unit tests for generator and builder (seeded random source), API tests for generation and the 409 rule.

## Out of scope
Public resolver and content negotiation (WP-023), w3id registration, slug rules (WP-010).

## Human steps
Set the production `BASE_URI` to `https://www.w3id.org/conserfairy/` (Q1).
