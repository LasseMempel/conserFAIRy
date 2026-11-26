# ADR-0020: Import modes, namespaces and deprecation of imported work

Status: accepted (2026-11-09); revises ADR-0002 (origins), ADR-0004 (replacement), ADR-0014 (base releases); closes Q23. Amended by ADR-0032 (own/foreign by namespace, modes act only at creation)

## Context
ADR-0002 knew two origins: `native` (edited in the app, platform URIs) and `uploaded` (read-only dump, original URIs). Real use is wider:
people upload their **own** vocabularies and ontologies to keep developing them under their existing URIs, or they take **foreign** work
as the starting point of a new one. Vocabularies and ontologies differ in practice: a reused concept becomes a new concept (new URI,
`skos:exactMatch` to the original), but a reused CIDOC class stays a CIDOC class.

## Decision

### Three questions, asked in order
The import dialog asks a decision tree, not three independent checkboxes; each answer narrows the next.

1. **Frozen or editable?** Frozen → mode `frozen`, no further questions.
2. **Purpose (editable only):** continue my own work → mode `continued`; reuse as a new work → mode `reused`.
3. **Namespace (`reused` only):** the conserFAIRy namespace (`BASE_URI + slug + "/"`, default) or an own base URI typed by the user.
   In `continued` the namespace is the original one (detected from the file, confirmed by the user).

Projects created empty in the app have mode `new` (namespace: conserFAIRy by default, or an own base URI).
The mode is stored in `Project.origin` (`new` | `frozen` | `continued` | `reused`) and does not change later.

### What gets a new URI
| Mode | Vocabulary | Ontology |
|---|---|---|
| `frozen` | nothing; read-only | nothing; read-only |
| `continued` | nothing; new concepts are minted in the original namespace | nothing; new elements are minted in the original namespace |
| `reused` | **new** scheme URI and **new** concept URIs; `skos:exactMatch` to each original (as in Frankenvok, ADR-0002) | **new** ontology URI only; reused classes and properties **keep** their canonical URIs; new elements are minted in the chosen namespace |
| `new` | everything is minted in the namespace | everything is minted in the namespace |

- `continued` may instead give every own entry conserFAIRy addresses (import choice, default; WP-219, Q177, 2026-11-26): own entries are
  minted like `new` ones and keep their old URI as a match (`skos:exactMatch`, `owl:equivalentClass`, `owl:equivalentProperty`); the base
  release carries the new addresses. Existing projects are not moved; an export is imported again instead.
- Elements that keep their URI have `local_id` = full URI (as before). Minted elements have `local_id` = notation and URI = namespace + `local_id`.
  One project can contain both (a `continued` vocabulary with new concepts).
- New elements always use the existing notation pattern (6 characters, ADR-0002), editable in the create form before saving. A per-project
  URI-pattern dialog is backlog.
- The project URI (concept scheme or `owl:Ontology`) is kept from the file in `frozen`/`continued`; otherwise it is derived as `BASE_URI + slug`
  (or the own namespace without its trailing `/` or `#`).

### Foreign elements in ontologies
In a `reused` ontology the reused elements are copies with canonical URIs that the project does not own. They are **read-only** (no edits of
labels or relations under their URI; changes are made by own subclasses/properties, ADR-0014) and they can only be **included or removed**.
Removing a foreign element is never a deprecation, also after a release: the next release simply does not contain it; older releases keep it.

### Published means "contained in a release"
- An element may be deleted while no release of its project contains it. Afterwards it can only be deprecated (ADR-0004).
- `frozen` and `continued` imports create a base release (version from `owl:versionInfo`, otherwise `"1"`): the imported state counts as
  already published, so deleting an imported element of one's own work deprecates it.
- `reused` imports create **no** base release; the source is recorded in `Project.provenance` (ADR-0009). Imported elements are drafts of
  the new work and can be deleted for good until the project's first release.

### Deprecation
- A deprecated element has `status=deprecated` and optionally `replaced_by`: a reference `{"ref": local_id}` (same project) or `{"uri": …}`
  (any other project or external). It is mirrored as a `dcterms:isReplacedBy` link (ADR-0015), so where-used and delete checks see it.
- RDF: `owl:deprecated true` and `dcterms:isReplacedBy <uri>`. No deprecation date or reason is stored (MVP).
- Import reads both: `owl:deprecated true` → `status=deprecated`; `dcterms:isReplacedBy` → `replaced_by`.

### Rights
No gate on import. The dialog shows the license found in the file (or `unknown`) with a warning that the user is responsible for whether it
allows use, modification and republication. The publish gate of ADR-0009 stays unchanged.

### Identity and location
- A resource's **identity** is always its canonical URI (platform PID or the owner's URI); exports use it.
- Its **location** in the app is a UI route (`/p/:slug/…` with the notation or the URL-encoded `local_id`) for every mode.
- The resolver (WP-038) serves only the conserFAIRy namespace. Own and original namespaces do not resolve to the app; their elements are
  reached through the app's routes, search and links. The app never mints temporary URIs.

## Why
The tree gives four meaningful outcomes and no invalid combinations. "Contained in a release" is a precise, checkable rule that makes
`continued` work behave like published work and `reused` work like a draft, without a separate setting. Keeping canonical URIs for reused
ontology elements follows Linked Data practice; re-minting reused concepts follows SKOS practice (new scheme, mapped concepts).

## Consequences
- Domain model: `Project.origin` gets the four modes; `Project.namespace` and `Project.uri` (both nullable, derived when empty) are stored;
  `Resource.replaced_by` becomes a reference. Migration: `native` → `new`, `uploaded` → `frozen`.
- `UriBuilder` builds per resource (absolute `local_id` → as is; else namespace + `local_id`), not per project mode.
- Editing remote vocabularies in place (for example writing back to DANTE through its ingestion API with a user's key) is a late backlog item;
  it would be a `continued` project with a remote store and needs its own ADR (Q21 stays decided "no" until then).
