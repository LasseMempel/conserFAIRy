# WP-137: Property candidates across built-on releases

Status: done

Tier: strong +review   ·   Depends on: WP-120, WP-132   ·   Size: M (one commit series)

## Goal
The form designer's property candidates come from the form's data model release **and every release it builds on** (transitively,
`Project.imports`, cycles allowed): a KuR class gets the CRM properties of its CRM superclasses, each candidate says where it comes
from, which value classes are term classes, and which properties name or identify a thing (ADR-0029 § 3–5, ADR-0028 § 2, 6).

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 3–5; `docs/adr/0028-records-are-things-forms-are-views.md` § 2 (identifier
field), § 6 (name properties); `docs/domain-model.md` § Project (`imports` only), § Release (snapshot line);
`backend/core/services/property_candidates.py`; `backend/core/services/releases.py` (`snapshot`, `imported`, `resources_by_uri`);
`backend/core/services/profiles.py` (`property_candidates`); `backend/core/schemas/profile_api.py` (`PropertyCandidateOut`);
`docs/open-questions.md` § Q108.

## Seams
- `ReleaseService.snapshot` gains `imports` (D1): every release written afterwards; `tests_releases.py` (byte-stable snapshot).
- `PropertyCandidates.is_class` / `classes()`: `ProfileService.start`, `GET …/releases/{v}/classes` (own classes only, unchanged);
  `tests_profile_start.py`.
- `GET …/profile/properties` response: designer `AddFieldDialog` (`usePropertyCandidates`); `make api-check`, `add-field-dialog.test.tsx`
  (fixtures get the new fields, no UI change here).
- Readability: a built-on release of a project the caller cannot read is skipped silently (no hint that it exists, as `imported`);
  `tests_property_candidates.py` (private import).

## Tasks
1. `ReleaseService.snapshot`: `imports` = sorted `[{project, version}]` of an ontology project's `imports` (D1). Domain model § Release.
2. New class `ReleaseChain` (`core/services/release_chain.py`): from one release, the built-on releases breadth-first with a visited set
   (CRMsci ↔ CRMinf), each once; a missing imported version is skipped; releases of projects the user cannot read are skipped. Rows
   by URI merged in that order (the first release that defines a URI wins); per URI the release it came from.
3. `PropertyCandidates(release, user)` reads the chain: `superclasses` across releases; `for_class` ranks own-release properties of
   the class first, then properties inherited through superclasses (also CRM ones), then those without a domain.
4. Each candidate gains `source` (`{project, version, title}` of the defining release; `own` = the form's data model) and per range
   class `{uri, label, term}`; `term` = the class is (transitively, across the chain) a subclass of a term root (`TERM_ROOTS` setting,
   default `crm:E55_Type`, `skos:Concept`; ADR-0029 § 4). The `range`/`ranges`/`range_label` fields go (one list, D2).
5. `role` per candidate: `name` (`rdfs:label`, `skos:prefLabel`, `dcterms:title`, `schema:name`, `foaf:name`, `crm:P102_has_title`,
   `crm:P1_is_identified_by` with an `E41_Appellation` range, subproperties of these), `identifier` (`dcterms:identifier`, `P1` with
   `E42_Identifier`, subproperties), else null. One module of these lists (`core/services/naming_properties.py`), used again by 139.
6. `reverse=true` on the endpoint: properties whose **range** holds the class (or a superclass), offered as inverse step, named by
   their `inverseOf` partner where one exists (`reverse_label`).
7. `MAX_CANDIDATES` stays; CRM 7.1.3 + extensions: one request under 300 ms on the seeded data (measured in the test, not asserted).
8. `docs/STATUS.md` (Releases, Profiles lines), `CHANGELOG.md`; Q108 moves to `docs/archive/decided-questions.md` with the answer.

## Acceptance criteria
- For a KuR class under `crm:E22_Human-Made_Object`, the candidates include `crm:P45_consists_of` (inherited, source CIDOC CRM).
- Two ontologies importing each other give each candidate once, and the request ends.
- A range under `crm:E57_Material` (→ `E55_Type`) is `term: true`; a range in no chain release is `term: false`, label empty.
- `rdfs:label`, a subproperty of it, `P1` with `E42` get `role` `name` / `name` / `identifier`.
- `reverse=true` for `crm:E22` lists `P31_has_modified` (reverse label `P31i_was_modified_by`).
- A built-on release of a private project of someone else adds nothing and reveals nothing.

## Tests required
pytest: chain order and cycle, private import skipped, inherited CRM candidates, term detection across releases, roles, reverse
candidates, snapshot `imports`; permission test of `…/profile/properties` (reader allowed, non-member of a private profile 404).

## Out of scope
Designer UI (WP-136); applying roles to record names (WP-139) or identifier fields (WP-158); CRM checks (WP-144).

## Review focus
The visited set and readability filter of `ReleaseChain` (no leak of private projects through `source`); no N+1 over chain releases.

## Decisions
- D1: Where the built-on releases of a release come from. **Recommendation: the snapshot records `imports`** (the form uses what the
  data model built on when it was published; a later change of `imports` does not change old releases). Alternative: the project's
  current `imports` (no snapshot change, but releases stop being what they were). Dev databases are reset, so old snapshots need no fallback.
- D2: Replace `range`/`ranges`/`range_label` by one `ranges` list of `{uri, label, term}`. **Recommendation: yes** (only the designer
  reads them; no second shape).

- Approved by the human 2026-11-16 ("Go!", all as recommended).

## Human steps
Reset the dev database after this package (`make db-reset && make demo`), since snapshots gain `imports`.

## Result
Done 2026-11-16. `ReleaseChain` (`core/services/release_chain.py`), `NamingProperties` (`core/services/naming_properties.py`),
`PropertyCandidates(release, user)` over the chain, snapshot `imports`, `TERM_ROOTS` setting, `reverse` query parameter. Tests:
`core/tests_release_chain.py` (chain, cycle with a query bound, private import, P45, E57 term, roles, P31 reverse, endpoint 200/404),
`core/tests_property_candidates.py` updated. Measured: about 10 ms per inherited request on CRM 7.1.3 (task 7, not asserted).
Not done: snapshots made before `seed_cidoc` links later imports lack them (Q119).

## Review
2026-11-16, Claude Opus 5.5 (batch review Things 1, diff `reviewed..HEAD`).
- Scope, criteria: all six acceptance criteria have tests in `core/tests_release_chain.py` (P45 inherited from CRM, cycle a ↔ b
  with a query bound, E57 term / unknown range, roles, P31 reverse with `P31i` label, private import adds nothing and its slug does not
  appear in the candidates); `make tested` covered the batch. `TERM_ROOTS` in `settings.py` is outside the security block.
- Review focus: `ReleaseChain._walk` filters every built-on release by `ProjectPermissions.visible_projects` (anonymous → public only),
  the start release is checked by `ProfileService.property_candidates` (`can_view`, else 404); `source`, labels and term flags come
  only from readable releases. One query per chain level, snapshots read once, `superclasses` cached per class: no N+1.
- Seams looked at: `ReleaseService.snapshot` (readers of `imports`: only `ReleaseChain`), `PropertyCandidates.classes`/`is_class`
  (`ProfileService.start`, `releases/{v}/classes`: own rows, unchanged), `GET …/releases/{v}` (raw snapshot download, see note).
- Note (open, Q121): the release download now names a private built-on project's slug and version. Not fixed: it would make the
  download depend on the reader; the slug is already visible in reference URIs.
- Verdict: **pass**.
