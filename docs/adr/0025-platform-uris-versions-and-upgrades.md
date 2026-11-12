# ADR-0025: One defining project per platform URI; releases as versions; opt-in upgrades

Status: proposed (2026-11-12). Discussed with the human 2026-11-12 (after WP-072); B2 path, B4 unreleased, B5 frozen-only and B1 refusal details decided the same day;
B3 detail decided; open: B4 detail below. Extends ADR-0002, ADR-0004,
ADR-0014 and ADR-0020; replaces nothing of them.

## Context
WP-072 made duplicate URIs safe: overlaps only warn, links resolve predictably, deletes detach links. That is right for **foreign**
namespaces (`https://example.org/…` can be imported by anyone, as often as they like). For the **conserFAIRy namespace** it is not
enough. Facts found in the code (2026-11-12):
- Minted URIs are unique (slug + notation), and `namespace`/`uri` under `BASE_URI` are refused at input (`_not_platform_uri`). But the
  importers do not check kept URIs: a file whose terms already carry conserFAIRy URIs (a re-imported export, or a forged file) keeps
  them in a second project.
- `LinkBuilder.resolve_uri` compares `{uri}` values with `local_id`; minted resources store the notation, not the URI, so a `{uri}`
  link to a conserFAIRy URI never resolves today.
- Releases have no version IRI (only `owl:versionInfo` text in some exports). `Project.imports` links project to project, so it does
  not say which version of an ontology is built on. `Profile.ontology_release` is fixed for good: a profile cannot move to a newer
  version of its data model. A documentation project can re-pin, but only when every record still fits (Q43).
- A form field's binding follows the vocabulary by scheme URI and searches its **working copy**, including unpublished concepts.
- The main cause of duplicates is missing: a newer edition of an imported vocabulary or ontology cannot become a new release of the
  existing project (Q51 "later"), so users import it as a second project.

## Decision
**Answered (human, 2026-11-12):** B1, B4, B8 and the reuse rule in B3; no "own copy" mode for conserFAIRy ontologies (reuse already
lets you remove what you do not need and add your own); a released personal project joins an organisation only by reuse (ADR-0026).

- **B1 One defining project per platform URI.** A URI under `BASE_URI` is *defined* by exactly one project: the one whose namespace it
  is in. Other projects may *reference* it (a reused ontology element: read-only, removable, from one release), never define it.
  - Frozen and continued imports refuse kept URIs under `BASE_URI` (they would define them a second time). The way to bring in a newer
    edition of a conserFAIRy project's export is a release of that project, not an import.
  - Reused vocabulary imports mint new URIs anyway (ADR-0020); nothing changes.
  - Reused ontology imports may keep conserFAIRy element URIs only when a readable project defines them in a release (B3).
  - A `{uri}` link to a conserFAIRy URI resolves to the defining project only (slug and local id parsed from the URI), never to a
    project that references it. Foreign URIs keep the WP-072 order.
- **B2 Releases get version IRIs.** Platform projects: computed, never stored (like every platform URI, ADR-0002). Foreign projects:
  the file's `owl:versionIRI` if it has one (stored on the release), otherwise none.
- **B3 Building on another ontology means building on one release.** `Project.imports` points to releases, at most one release per
  imported project. A reused element under `BASE_URI` must be defined in one of the imported releases; its definition is the one of
  that release, and exports write it with `rdfs:isDefinedBy <version IRI>` (the usual way to reuse single terms of another ontology).
  `owl:imports` in an imported file resolves to the release with that version IRI, else to the latest release of the matching project.
- **B4 Other projects use released vocabulary content only.** Pickers and binding checks of other projects offer concepts of the
  vocabulary's latest release; unpublished concepts stay inside their own project.
- **B5 Upgrades are opt-in, with a dry-run report** (the same pattern as imports):
  - a profile moves to a newer release of its data model: every path step, the root class and every target class must exist in the
    new release (missing → refused with a list; deprecated → warning);
  - a reusing ontology moves to a newer release of what it builds on: the reused elements must still exist (same rules);
  - a documentation project moves to a newer form release: records whose keys still exist fit as they are (record keys are property
    names of the path, so unchanged paths keep their keys); the report lists the rest; refused while any record does not fit (Q43:
    automatic mapping beyond equal paths and a guided mapping screen come later);
  - a frozen project receives a newer edition of its source file as a new release: the report lists added, changed and removed
    entries; removed ones stay as deprecated (published entries are never deleted, ADR-0004).
  Nothing upgrades by itself and nothing downstream changes until its owner upgrades it: releases are immutable, so every older
  chain (vocabulary release → ontology release → profile release → records) stays valid.
- **B6 Vocabularies are the exception to B5:** a binding names the vocabulary, not a version, and follows its latest release (B4).
  Stored values keep their URI and label; a value whose concept was deprecated in a later release gets the existing warning.
- **B7 Removing a reused element** (ADR-0020) stays possible at any time; the next release of the reusing project does not contain it.
- **Details (human, 2026-11-12):** platform version IRIs are `BASE_URI + slug + "/version/" + version` (a 6-character notation can
  look like a version, e.g. `ABC234`); a vocabulary without any release is not offered to other projects (the binding editor says "not
  published yet"); no data migration of existing `imports` rows (dev databases are reset); newer editions (B5) only for **frozen** projects in the first package; a reused ontology element under `BASE_URI`
  that no readable release defines is refused without saying whether a private project holds it.
- **B8 No "own copy" of a conserFAIRy ontology.** Reuse plus own elements covers it; a changed definition is an own class with an own
  URI and a "derived from" link.

## Open (decide before the packages become ready)
- **B4 detail** (reworded after the human's question, 2026-11-12): vocabularies are not versioned for other projects; they see the
  **current** vocabulary. The latest release is only the gate "published or not": offered are concepts that are in the latest release
  (= ever released, since published concepts are never deleted, ADR-0004), with current labels and current status; deprecated ones are
  not offered for new values, held values get the existing warning with `replacedBy`. Concepts never released stay inside their own
  project, because unreleased concepts may still be deleted and a value in another project would then point to a URI that never existed.
  *Recommended.* Alternative: offer the whole working copy and refuse deleting an unreleased concept that another project holds.

## Why / options
- *Keep WP-072 for every namespace (warn only):* fine for foreign namespaces, which nobody here controls. For the own namespace it
  breaks the promise of a PID: one URI, one definition, one place the resolver points to.
- *Block every duplicate URI, also foreign ones:* blocks legitimate copies (two groups using the same Getty subset) and lets the first
  importer squat a foreign namespace (Q51, decided: warn only).
- *Versioned URIs for every element (`…/1.0/ClassA`):* breaks reuse across versions; OWL practice is stable element URIs plus version
  IRIs for the ontology.
- *Floating references for ontologies too:* a profile would silently change meaning when the ontology changes; pinned releases plus an
  explicit upgrade keep records valid against what they were checked with.

## Consequences
- Domain model (on approval): `Release.version_iri` (text, nullable, foreign projects only); `Project.imports` becomes M2M → `Release`
  (ontology only, at most one release per imported project). No other new field; the "upgrade" actions change existing FKs
  (`Profile.ontology_release`, `Project.imports`, `Project.pinned_profile_release`) or add a release.
- Work packages (drafts): WP-095 version IRIs and release-based imports; WP-096 platform URIs defined once; WP-097 released vocabulary
  content for other projects; WP-098 newer edition of a frozen import; WP-099 profile on a newer data model release; WP-100
  documentation on a newer form release (equal paths).
- Q43 gets its first answer (equal paths now, mapping later); Q51's "later" part becomes WP-098.
