# Domain model

Single source of truth for entities and fields. Agents must not add entities or fields that are not listed here;
propose a change in `docs/open-questions.md` instead. Work packages point at sections (`domain-model.md § Projects`).
Revised 2026-11-09 to match ADR-0001…0020; 2026-11-15 for ADR-0028 and ADR-0029 (marked *(0028)*/*(0029)*).

## § Overview

```
Vocabulary projects ─┐                       ┌─ vocabulary projects (internal)
 (scheme + concepts) ├─►  Ontology project ─►│  Profile (form template + vocabulary bindings) ─►  Documentation project
External sources ────┘     (classes,          └─ external sources (DANTE, Getty, ...)                (records = entities)
 (via adapters)             properties)
```

- **Vocabulary** (SKOS): one concept scheme (`ConceptScheme` model, stored on the project) + concepts. Tree via `broader`; one parent per concept in the MVP.
  External sources (DANTE, Getty, …) are read via adapters (ADR-0008).
- **Modes** (`Project.origin`, ADR-0020): `new` (created in the app), `frozen` (read-only import, original URIs), `continued` (own work imported to
  continue it, original URIs), `reused` (foreign work as the start of a new one: new concept URIs; for ontologies only a new ontology URI).
  The mode acts only at creation; afterwards `origin` is provenance (exports, import report). Own vs foreign follows the namespace,
  `frozen` is the only read-only mode, and every editable ontology may build on others (ADR-0032).
- **Ontology** (OWL, simplified): classes, super-classes, properties with domain and range (lists, union meaning) and an optional inverse
  *(0029)*; equivalent classes/properties *(0028 § 12)*. CIDOC CRM and its extensions are shipped as the reference model; term classes are
  subclasses of `crm:E55_Type` or `skos:Concept` *(0029 § 4)*. Ontology elements keep canonical URIs; frozen and
  foreign elements are extended, never edited (ADR-0014, ADR-0020). The ontology does not say which vocabulary a property uses (ADR-0008).
- **Profile**: its own project kind; references one ontology release (several profiles per ontology); a set of **class forms** *(0028)*: per
  class which properties are asked, order, grouping, obligation, repeatability, widget, bindings, and a mode per relation to another class
  (ADR-0010, ADR-0019). Exchanged as SHACL (`docs/import-formats.md § SHACL profile`).
- **Documentation project**: pins one profile release; holds records of every class the form covers, each with its own address *(0028)*.

## § Field type conventions
- IRIs, URIs, `local_id`, `target_uri`, endpoints: `TextField` (no length limit; kept original URIs are stored as full-URI local ids).
- Enumerations (`kind`, `role`, `status`, ...): `CharField` with `choices`. Slugs: `CharField(max_length=40)`.
- Language maps and lists: `JSONField`. All user text follows ADR-0018 (max lengths are enforced in the Pydantic/Ninja schemas, not the column).

## § Users and projects

| Entity | Fields (besides id, created_at, updated_at) | Notes |
|---|---|---|
| `User` | orcid (unique), display_name, email (nullable, see Q7) | Django user; created via ORCID login only |
| `Project` | slug (unique, fixed at creation; ADR-0031), kind (`vocabulary`\|`ontology`\|`profile`\|`documentation`), origin (`new`\|`frozen`\|`continued`\|`reused`; fixed at creation, provenance only afterwards; ADR-0020, ADR-0032), namespace (text, nullable: own or original base URI; empty = `BASE_URI + slug + "/"`), uri (text, nullable: kept concept scheme / ontology URI; empty = derived), title (lang map), description (lang map), visibility (`private`\|`public`), status (`staging`\|`draft`\|`released`), languages (list of tags, default `["de","en"]`), license (URI), provenance (JSONB list of {source_uri, title, license, attribution, retrieved_at}), rights_confirmed_by/at, metadata (JSONB: creators/contributors as {orcid?, name}, subject, further DCTERMS from a fixed picklist; for vocabularies validated together with title/description/license by the `ConceptScheme` model; ADR-0011), revision (int, +1 on every resource write; ETag, ADR-0015), imports (M2M → `Release` of ontology projects, ontology only, at most one release per imported project; ADR-0014, ADR-0025 B3), import_report (JSONB, nullable; last file import of a vocabulary, ontology or profile), pinned_profile_release (FK Release of a profile project, documentation only), binding_overrides (JSONB, documentation only; ADR-0008), organisation (FK Organisation, nullable, set at creation, fixed; ADR-0026 C4) | conserFAIRy namespace = `BASE_URI + slug + "/"`, in an organisation `BASE_URI + segment + "/" + slug + "/"` (computed, never stored; only other namespaces are stored); `staging` only for vocabularies created by table import (ADR-0002); `frozen` projects are read-only |
| `Membership` | project, user, role (`owner`\|`editor`\|`contributor`\|`viewer`) | unique (project, user); at least one owner per personal project; organisation projects: fallback owners (ADR-0026 C5) |
| `Organisation` | segment (unique, slug pattern, fixed at creation; reserved against project slugs), name (lang map), identifiers (JSONB list of http(s) IRIs; each in at most one organisation), verified_by (FK User, nullable), verified_at | created only by `manage.py create_organisation` (ADR-0026 C2, C7); platform URI `BASE_URI + segment + "/"`; list public (C9) |
| `OrganisationMembership` | organisation, user, role (`admin`\|`member`), source (`manual`\|`federation`) | unique (organisation, user); at least one admin; `source` never read by permission checks (C3) |

## § Resources and links

| Entity | Fields | Notes |
|---|---|---|
| `Resource` | project, type (IRI; records: the class of their class form *(0028)*), local_id (text, nullable only while the project is `staging`; records: a notation like every resource *(0031)*), data (JSONB), status (`active`\|`deprecated`), replaced_by (JSONB reference `{"ref"}`\|`{"uri"}`, nullable; mirrored as a `dcterms:isReplacedBy` link; ADR-0020), issues (JSONB list, records only; ADR-0017), created_by | unique (project, local_id), nulls ignored; minted: URI = namespace + local_id; kept original URIs: local_id = full URI (ADR-0020) |
| `ResourceLink` | source (FK), property (IRI), target (FK, nullable), target_uri (text; absolute URI for external/URI-identified targets, empty for internal targets with a minted local id), inverse (bool, default false: the row of an inverse step `^P` of a record; the statement runs target → source, WP-155) | rewritten from `data` on every Resource write in the same transaction (records too, *(0028 § 5)*); `target` set when the URI resolves to an app Resource; read only through `GraphService` (ADR-0015) |
| `Release` | project, version (string), version_iri (text, nullable: the file's `owl:versionIRI` of a foreign project's base release; platform version IRIs are computed, ADR-0025 B2), snapshot (JSONB; ontology projects also `imports`, the sorted `[{project, version}]` it builds on, WP-137; documentation projects also the pinned profile release `{project, version}`, WP-025), created_by | immutable (ADR-0004); `frozen` and `continued` imports create a base release automatically (version from `owl:versionInfo`; a prose versionInfo: the last segment of `owl:versionIRI`, the prose stays as `versionInfo` in `Project.metadata`, WP-120; else `1`); `reused` imports do not |

`Resource.type` examples: `skos:Concept`, `owl:Class`, `owl:ObjectProperty`, `owl:DatatypeProperty`,
and for records the class of their class form (for example `kur:Objekt`, `kur:Eingriff`; ADR-0028).

## § Resource data format (JSONB)

- Keys are property local names without namespace (`prefLabel`, `broader`, `definition`, ...), as declared in the property registry (ADR-0016).
- Language maps: `{"de": "…", "en": "…"}`; multi-valued: `{"de": ["…"]}`.
- References: `{"ref": "<local_id>"}` (same project) or `{"uri": "<absolute URI>"}` (any other project or external); in records a `{uri}`
  reference also keeps the target's name when linked: `{"uri": "…", "label": {"de": "…"}}` *(0028 § 7)*.
  Reference fields in records also accept a local or legacy identifier `{"identifier": "X878732"}` (no record or URI yet; an info issue, Q40).
- Concept values in records: `{"uri": "…", "label": {"de": "…"}, "unverified": false}` for any source (ADR-0008), or free text `{"text": "…", "lang": "de"}` (ADR-0021).
- Same as *(0028 § 11–12)*: records hold `sameAs` and `seeAlso` (lists of references, keys outside the profile's fields); concepts
  `exactMatch`/`closeMatch`; classes `equivalentClass`, properties `equivalentProperty` (lists of references). Properties: `domain` and
  `range` are lists of references (union), `inverseOf` a reference *(0029 § 5–6)*.
- Inline nested parts of a record (*part of*, ADR-0028): nested JSON objects inside the parent's `data`; they are not Resources. Record keys follow the profile's path
  steps: the local name of the step property, `^` before it for an inverse step, `@` + the local name of the class when sibling steps share
  the property (`P70_documents@Objekt`), `~2`, `~3`, … when two sibling properties share a local name (keys never contain `.` or `/`); repeating steps hold arrays (`core/services/profile_tree.py`, WP-017).
- Derived properties are never stored: `narrower`, `inScheme` (every concept), `topConceptOf`/`hasTopConcept` (concepts without `broader`), `notation` (= local_id), URI, `rdf:type` (ADR-0011).
- **Validation:** built-in types (SKOS, OWL) and the concept scheme data of a vocabulary project by their Pydantic model in `core/schemas/` (ADR-0016); records by the two JSON Schemas generated from the
  pinned profile: structure errors reject the write, conformance problems are stored in `issues` (ADR-0017).
- RDF is always derived from this JSON, never stored as the primary copy (ADR-0001).

## § Profiles and records

| Entity | Fields | Notes |
|---|---|---|
| `Profile` | project (one-to-one, kind `profile`), ontology_release (FK Release of an ontology project), class_forms (JSONB list in page order, the order the pages were added, below; replaces root_class + fields *(0028)*; no page comes first, WP-172), derived_from (FK Release of another profile project, nullable) | title, license, status and releases come from its project; a profile release snapshots `class_forms`. The KuR profile is imported from `fixtures/seeds/kur-shapes.ttl` (one class form per node shape) |

**Class form** *(0028 § 3, 0031 § 3)*: `class` (IRI, unique in the profile; names the class form), `fields` (field config, below; paths start at this class), `groups` (list of
{id, label (lang map), order}: chapters), `vocabulary_defaults` (list of {term_class (IRI), bindings}: default bindings for fields whose value
is that term class *(0029 § 4)*). Profiles stored before ADR-0028 become one class form (their root class) whose relations are all `inline`.

**Field config** (one entry per property path): `path` (list of steps `{property, inverse, class}` from the class form's class, Q28; one field per path), `repeat_at` (index of the step that repeats, null = not repeatable), `label` (lang map, optional override),
`obligation` (`mandatory`\|`conditional`\|`recommended`\|`optional`), `repeatable` (bool), `value_kind` (`text`\|`number`\|`date`\|`uri`\|`text_or_uri`\|`concept`\|`entity`),
`datatype` (XSD IRI of text/number/date fields), `widget` (`text`, `textarea`, `number`, `date`, `checkbox`, `select`, `picker`, `details`), `options` (list of `{value, label (lang map)}` for choice fields, from `sh:in`: IRIs with labels from the shapes, or literals; release snapshots before WP-069 hold plain IRIs),
`target_class` (IRI: for `entity` fields the class of the value; a target with its own class form makes the field a relation to records, else its parts follow as longer paths *(0028 § 3, 2026-11-26)*; a relation's link is stored in this record when the last step runs forward, in the target records (which hold the forward field) when it is inverse, and a path never continues behind a step to a page (WP-227, nothing stored); for `concept` fields the term class of the value, from the candidate's range or `sh:class`, WP-158), `order`, `group` (group id), `description` (lang map), and for `concept` fields `bindings`:
list of `{source (FK VocabularySource, optional), scheme (URI), roots (list of URIs), select ("leaf"|"any"), allow_manual (bool)}`; without `source`
the source is looked up by scheme URI at use time among the sources the user may use (Q33-D3).

## § Vocabulary sources (ADR-0008)

| Entity | Fields | Notes |
|---|---|---|
| `VocabularySource` | kind (`internal`\|`jskos`\|`sparql`), title (lang map), project (FK, `internal` only), endpoint (nullable), scheme_uri (nullable), config (JSONB: preset, query templates, rate limit), license_info (JSONB), enabled, created_by | admin-managed in the MVP (remote kinds are code, their endpoints are rows); an `internal` source is created by the services for every vocabulary project and is searchable exactly when its project is readable (Q29) |

Adapters (`internal`, later `jskos`, `sparql`) expose `search`, `roots`/`children`, `ancestors`, `get` and return `ConceptRef {uri, labels, notation, scheme, has_children, license?}`.
External services are only called by the backend, only for registered sources.

## § Collaboration (post-MVP)

| Entity | Fields | Notes |
|---|---|---|
| `Annotation` | project, target_resource (FK, nullable), target_annotation (FK, nullable), motivation (`commenting`\|`replying`\|`editing`), body (plain text, ADR-0018), patch (JSONB, only `editing`), status (`open`\|`closed`, roots only), outcome (`accepted`\|`rejected`\|`withdrawn`\|`resolved`, nullable), closed_by, closed_at, deleted_at, deleted_by, created_by | exactly one target; IRI `namespace + "comments/" + uuid` (ADR-0013) |

Change suggestions: an `editing` annotation carries a JSON Merge Patch against the target's `data`; accepting applies it through the normal write path.

## § Roles and permissions

| Action | viewer | contributor | editor | owner |
|---|---|---|---|---|
| Read (private project) | ✓ | ✓ | ✓ | ✓ |
| Comment, reply | – | ✓ | ✓ | ✓ |
| Suggest change (`editing` annotation) | – | ✓ | ✓ | ✓ |
| Edit resources/records/profiles directly, accept/reject suggestions | – | – | ✓ | ✓ |
| Create release, deprecate resources | – | – | ✓ | ✓ |
| Manage members, change visibility, delete project, pin a profile release (documentation) | – | – | – | ✓ |

- Public project: any logged-in user acts as `contributor`; anonymous users read only. Private projects answer 404 to non-members.
- Reuse: any logged-in user may pin a public released profile, bind public vocabularies, use public ontologies, and derive a copy of a public profile (ADR-0019).
- Any logged-in user may create projects and becomes its first owner; several owners are allowed. Reviewer = temporary `contributor`.
- `frozen` projects and release snapshots are read-only for everyone; only metadata changes and deletion (if unreferenced) are allowed.
  Foreign elements of a `reused` ontology are read-only; they can only be removed from the project (never deprecated, ADR-0020).
- Deleting a project is only possible while it has no release. A resource can be deleted while no release contains it; afterwards it is deprecated.
- A site admin (Django superuser) acts as fallback owner and manages `VocabularySource`. No object-permission library (ADR-0005).

## § Releases and deprecation (ADR-0004)
A release freezes a project (all active and deprecated resources) as JSON with a version string. Documentation projects pin releases, not live projects.
"Published" = contained in a release of the project (ADR-0020). A published resource is never deleted; it gets `status=deprecated` and optionally
`replaced_by` (internal or external; `owl:deprecated true`, `dct:isReplacedBy`). No date or reason is stored. Imports keep both.
Any resource (records included) may be deprecated, published or not; an internal `replaced_by` rewrites the project's own `{ref}` links to the
replacement in the same transaction; other projects' links are never rewritten (ADR-0031 § 4–5).

## § Identifiers (ADR-0002)
- Base namespace `https://www.w3id.org/conserfairy/` (`BASE_URI`, lowercase); conserFAIRy project namespace = base + slug + `/`; other namespaces
  (own or original) are stored in `Project.namespace`. The project URI is `Project.uri` if kept, else derived (ADR-0020).
- Minted concepts (any namespace): `local_id` = `skos:notation`, 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, server-generated, unique per project,
  editable in the create form, immutable afterwards. Records are minted the same way (ADR-0031); their URIs become dereferenceable on publication (ADR-0002). Every address is fixed when its thing is first saved; there is no rename (ADR-0031).
- `frozen` and `continued` imports keep URIs (`local_id` = full URI) and notations (any value); new elements of a `continued` project are minted.
- `reused` vocabularies mint new notations and add the original as `skos:exactMatch`; `reused` ontologies keep element URIs and get a new ontology URI (ADR-0002, ADR-0009, ADR-0020).
- Version IRIs (ADR-0025 B2): platform projects `BASE_URI + slug + "/version/" + version` (computed); foreign projects the stored
  `Release.version_iri`, else none. `owl:imports` resolve to the release with that version IRI, else the latest release of the first
  readable ontology project with that URI.
- Every resource has an app route (notation or URL-encoded `local_id`); only the conserFAIRy namespace is served by the resolver.
- A URI under `BASE_URI` is defined by one project only (ADR-0025 B1): frozen and continued imports refuse kept platform URIs (scheme,
  ontology, version IRI, elements); reused ontology elements under `BASE_URI` must be in a readable release of the defining project,
  which is added to `imports`. A `{uri}` link to a platform URI resolves to the defining project (if readable), never to a reusing one.
- Foreign URIs are not unique across projects (anyone can import a file with someone else's URIs; overlaps only warn, WP-072). A `{uri}` link
  resolves to the same project, else the single match among connected projects the writer can read (ontology `imports`, vocabularies
  bound in the profile or the pinned profile release), else the single match among public projects; otherwise `target` stays empty.

## § Graph queries (ADR-0015)
Hierarchy, cycle checks, ancestors, children and where-used are answered by `GraphService` over `ResourceLink` (recursive CTE for single nodes,
one adjacency query for whole trees). No other code traverses links.

## § Import and export formats
- Vocabulary RDF upload (Turtle, JSON-LD, RDF/XML), exactly one concept scheme per file → mode `frozen` or `continued` (MVP), `reused` (post-MVP). Vocabulary CSV (ADR-0007) → mode `new` (post-MVP).
- Ontology RDF upload → ontology project in mode `frozen`, `continued` or `reused`; unsupported axioms and unresolved `owl:imports` listed in the import report (ADR-0014).
- Profile: SHACL profile file (`docs/import-formats.md § SHACL profile`), imported and exported losslessly (ADR-0019). Three-file setup: SKOS + OWL + SHACL in one flow.
- Exports: records as Turtle/JSON-LD (CIDOC-aligned via the ontology's property IRIs) with the form's generated SHACL shapes (its `/rdf` download, WP-047) and a SHACL report (MVP);
  SKOS Turtle/JSON-LD, CSV, record CSV (post-MVP). Parsers and exporters follow ADR-0018.
