# Domain model

Single source of truth for entities. Agents must not add entities or fields that are not listed here;
propose a change in `docs/open-questions.md` instead.

## Concept in one picture

```
Vocabulary projects ─┐                       ┌─ native vocabularies (in the app)
 (native | uploaded)├─►  Ontology project ─►│  Profile (form template + vocabulary bindings) ─►  Documentation project
External sources ────┘     (classes,          └─ external sources (DANTE, Getty, ...)                (records = entities)
 (via adapters)             properties)
```

- **Vocabulary** (SKOS): concept scheme + concepts. Tree via `broader`; one parent per concept (no polyhierarchy in MVP).
  Origin `native` (edited in the app) or `uploaded` (read-only RDF dump uploaded by a user; deletable while unreferenced; remote vocabularies are never copied).
- **Ontology** (OWL, simplified): classes with labels, super-classes, properties with domain and range. A range is a datatype,
  a class, or a concept (a value taken from some vocabulary). The ontology does **not** say which vocabulary (ADR-0008).
- **Profile**: per ontology release; decides which properties are asked, order, grouping, obligation, repeatability, widget, unit,
  nesting mode (`inline` | `reference`) and **vocabulary bindings**. OWL says nothing about forms; the profile does.
- **Documentation project**: pins one profile (and with it an ontology release and vocabulary releases); holds records that are
  filled via forms generated from the profile.

## Tables (PostgreSQL)

| Entity | Fields (besides id, created_at, updated_at) | Notes |
|---|---|---|
| `User` | orcid (unique), display_name, email | Django user; created via ORCID login only |
| `Project` | slug (unique, immutable after first release), kind (`vocabulary`\|`ontology`\|`documentation`), origin (`native`\|`uploaded`, vocabularies only), title (lang map), description (lang map), visibility (`private`\|`public`), namespace (URI), status (`draft`\|`released`), pinned_profile (FK, documentation only), license (URI), provenance (JSONB list of {source_uri, title, license, attribution, retrieved_at}), rights_confirmed_by/at, binding_overrides (JSONB, documentation only; ADR-0008) | native: namespace = `BASE_URI + slug + "/"`; uploaded: namespace is informational, resources use full URIs; uploaded projects are read-only |
| `Membership` | project, user, role (`owner`\|`editor`\|`contributor`\|`viewer`) | unique (project, user); at least one owner per project |
| `Resource` | project, type (IRI string), local_id, data (JSONB), status (`active`\|`deprecated`), replaced_by (FK, nullable), created_by | unique (project, local_id); native URI = namespace + local_id; for uploaded projects local_id is the full original URI |
| `ResourceLink` | source (FK), property (IRI string), target (FK, nullable), target_uri (string) | maintained by the backend on every Resource write; internal targets use `target`, external ones `target_uri` |
| `Release` | project, version (string), snapshot (JSONB), created_by | immutable; see ADR-0004 |
| `Annotation` | project, target_resource (FK, nullable), target_annotation (FK, nullable), motivation (`commenting`\|`replying`\|`editing`), body (text), patch (JSONB, only `editing`), status (`open`\|`closed`, roots only), outcome (`accepted`\|`rejected`\|`withdrawn`\|`resolved`, nullable), closed_by, closed_at, deleted_at, deleted_by, created_by | exactly one target; comment trees via `target_annotation`; IRI `namespace + "comments/" + uuid` |
| `VocabularySource` | kind (`internal`\|`jskos`\|`sparql`), title, endpoint (nullable), scheme_uri (nullable), config (JSONB: preset, query templates, rate limit), license_info (JSONB), enabled, created_by | admin-managed in the MVP (ADR-0008); `internal` sources point at vocabulary projects |
| `Profile` | ontology_release (FK), title (lang map), fields (JSONB, see below), derived_from (FK, nullable) | the shipped KuR standard profile is seeded from the KuR CSV |

`Resource.type` examples: `skos:Concept`, `skos:ConceptScheme`, `owl:Class`, `owl:ObjectProperty`,
`owl:DatatypeProperty`, `kur:HeritageObject` (a record entity of an ontology class).

## Profile field config (JSONB, one entry per property path)

`path`, `label` (lang map, optional override), `obligation` (`mandatory`\|`conditional`\|`recommended`\|`optional`), `repeatable` (bool),
`value_kind` (`text`\|`uri`\|`text_or_uri`\|`concept`\|`entity`), `widget` (`text`, `textarea`, `date`, `checkbox`, `radio`, ...),
`unit` (list, optional), `nesting` (`inline`\|`reference`), `order`, `group`, and for concept-valued fields `bindings`:
list of `{source (FK VocabularySource), scheme (URI), roots (list of URIs), select ("leaf"|"any"), allow_manual (bool)}`.

## Resource data format (JSONB)

- Keys are property local names without namespace (`prefLabel`, `narrower`, `broader`, `notation`, `definition`, ...),
  as in `plan/mappings/propertyMappings.json`.
- Language maps: `{"de": "…", "en": "…"}`; multi-valued language maps: `{"de": ["…"]}` (as in the JSON-LD of `metadata.json`).
- References to other resources: `{"ref": "<local_id>"}` (same project) or `{"uri": "<absolute URI>"}` (external).
- **Concept values in records**: `{"uri": "…", "label": {"de": "…"}, "unverified": false}` for any source (native, uploaded, external).
  The label is a snapshot; `unverified` is true for manually typed URIs that no source could resolve (ADR-0008).
- Inline nested parts of a record: nested JSON objects inside the parent's `data`; they are not Resources.
- Validated on every write with the Pydantic model for the `type` (draft models in `plan/pydantic schemes/`).
- RDF is always derived from this JSON, never stored as the primary copy (ADR-0001).

## Roles and permissions

| Action | viewer | contributor | editor | owner |
|---|---|---|---|---|
| Read (private project) | ✓ | ✓ | ✓ | ✓ |
| Comment, reply | – | ✓ | ✓ | ✓ |
| Suggest change (`editing` annotation) | – | ✓ | ✓ | ✓ |
| Edit resources directly, accept/reject suggestions | – | – | ✓ | ✓ |
| Create release, deprecate resources | – | – | ✓ | ✓ |
| Manage members, change visibility, delete project | – | – | – | ✓ |

- Public project: any logged-in user acts as `contributor`; anonymous users read only.
- Reviewer = a `contributor` membership that the owner removes later. No separate role.
- Any logged-in user may create projects and becomes its first owner; several owners are allowed.
- Uploaded projects are read-only for everyone (including owners); only metadata changes and deletion (if unreferenced) are allowed.
- Deleting a project is only possible while it has no release; released resources are deprecated, never deleted.
- A site admin (Django superuser) can act as fallback owner and manages `VocabularySource`. No object-permission library (ADR-0005).

## Change suggestions

An `editing` annotation carries `patch`: a JSON Merge Patch against `Resource.data` of its target.
Accepting applies the patch through the normal write path (validation, link update) and sets `status=accepted`.
Editors can also edit directly (UI choice "edit" vs "suggest"). Suggestions on suggestions are not supported;
discussion happens in replies.

## Releases and deprecation

A release freezes a project (all active and deprecated resources) as JSON with a version string.
Documentation projects pin releases, not live projects. After the first release a resource is never
deleted; it gets `status=deprecated` and optionally `replaced_by` (exported as `owl:deprecated`, `dct:isReplacedBy`).

## Identifiers (ADR-0002)

- Base namespace `https://www.w3id.org/conserFAIRy/`; native project namespace = base + slug + `/`.
- `local_id` of native vocabulary concepts = `skos:notation`: 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, server-generated,
  unique per project; the creator may overwrite the proposed value in the create form, but it is immutable once the concept exists.
- Imports into native projects mint new URIs with newly proposed notations (originals added as `skos:exactMatch`; see ADR-0002, rights ADR-0009). Uploaded projects keep original URIs.
- Records and ontology elements use the same scheme unless the ontology defines names (ontology classes/properties use their local names).

## Vocabulary sources and the picker (ADR-0008)

Concept-valued fields are filled through one `VocabularyPicker` that talks to the backend; the backend uses adapters
(`internal`, later `jskos` for DANTE, `sparql` for Getty) with the calls `search`, `roots/children`, `ancestors`, `get`.
Bindings (source, scheme, branch roots, selectable levels, manual URI allowed) are part of the profile. External services are only called
by the backend, only for registered sources.

## Import and export formats

- Vocabulary CSV: one row per concept; columns = SKOS local names with optional `@lang` (`notation`, `prefLabel@de`,
  `altLabel@en`, `definition@de`, `broader`, `exactMatch`, …); multiple values separated by `|`; empty `broader` = top concept;
  `broader` holds the parent's notation (ADR-0007). The KuR CSV in `schemas/` already uses this header style.
- RDF import (Turtle, JSON-LD): into native projects (new URIs) or as read-only uploaded projects.
- SKOS RDF export: Turtle and JSON-LD, derived from JSON.
- Record export: CSV (template generated from the profile) and CIDOC-aligned RDF; SHACL shapes derived from the profile.
- Forms: JSON Schema + UI schema generated from the profile (ADR-0003).
