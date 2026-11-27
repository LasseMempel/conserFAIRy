# WP-232: Bad Dürkheim example: vocabularies, data model, form and documentation from the NFDI4Objects knowledge graph

Status: done

Tier: strong+review   ·   Depends on: –   ·   Size: M (one commit series)

Impromptu package (human, 2026-11-27, for a meeting the same day): written after the work, documents what was built.
`+review` because the new command grants project ownership (roles); it touches no path of AGENTS.md § Security-sensitive areas.

## Goal
A second example next to the KuR one, built from real public data: the heritage objects knowledge graph of the NFDI4Objects use
case Bad Dürkheim (`data/Kulturerbeobjekte_Knowledge_Graph.ttl` in https://github.com/nfdi4objects/n4o_use_case_badduerkheim,
GDKE Rheinland-Pfalz, CC BY 4.0), loaded with one command, editable, in the organisation GDKE with an owner.

## Read first
- `docs/import-formats.md` § SKOS vocabulary, § OWL ontology, § SHACL profile
- `fixtures/examples/README.md`, `backend/core/management/commands/seed_example.py`
- `docs/adr/0026-organisations-and-institutional-namespaces.md` (C4: addresses contain the organisation segment)

## Seams
- `UriBuilder`: a derived namespace contains the organisation segment; `adopt_projects` refuses to move a project with entries and
  no own namespace (`tests_adopt_projects.py::test_a_project_with_entries_moves_only_with_its_own_namespace`).
- `ProjectService.create` fixes the organisation at creation for users; seeds have none (C6), so the command sets it afterwards,
  only for projects of no organisation (`test_a_project_of_another_organisation_is_refused`).
- `FallbackOwners` (ADR-0026 C5): the owner the command adds is an organisation admin, so a later leave keeps working; no test (unchanged code).
- Importers, `ProfileService.pin`, `RecordService`: used unchanged by the seed commands; the example loads with 0 hints.

## Tasks
1. `fixtures/examples/kulturerbe/`: `fundstellentypen.ttl` (8 site types), `epochen.ttl` (9 periods), `kulturerbe-ontologie.ttl`
   (thin CRM model: site, institution, two term classes, 26 properties), `kulturerbe-formular.ttl` (site page, 29 fields in 4 groups,
   site type and period bound to the two vocabularies, authorities as references to institution records; institution page),
   `kulturerbe-badduerkheim.json` (3 sites, 2 institutions, organisation `gdke`). Hand-written, not generated.
2. `manage.py adopt_projects <slugs> --owner <ORCID> [--organisation <segment>]`: the person becomes owner; the projects move into
   an organisation the person administers (checked by `OrganisationPermissions.can_manage`), in one transaction.
3. `make badduerkheim [ORCID=…] [STACK=1]`: CIDOC CRM, then (with ORCID) organisation `gdke` with that admin, the two vocabularies
   and the data model `continued` with the file's addresses, the form `continued`, the documentation project, then `adopt_projects`.
4. Row in `fixtures/examples/README.md`.

## Acceptance criteria
- `make badduerkheim ORCID=<iD>` on a database with that user: five projects in `gdke`, the four imported ones `continued`, the
  person owner of all five; the example reports 0 hints; a second run changes nothing (command, run 2026-11-27).
- `adopt_projects` refuses an unknown ORCID, a non-admin, an unknown slug, a project of another organisation and a project with
  entries in a derived namespace, without changing anything (`core/tests_adopt_projects.py`).

## Tests required
`core/tests_adopt_projects.py` (7 cases).

## Out of scope
Making the example part of `make demo`; GeoSPARQL geometries (the outline is a text field); the source's GDKE dating thesaurus
(site types and periods are mapped by hand to the two small vocabularies).

## Review focus
Ownership granted outside `MembershipService`; addresses that move with the organisation.

## Decisions
- D1 (human 2026-11-27): the user asked for "contributor"; the agent made them owner, because changing vocabularies, data model
  and form needs it. Reported to the human.

## Human steps
After `make db-reset`: `make demo badduerkheim ORCID=<your iD>` (the iD must have logged in once).

## Result
- Concept values in the example are `{uri, label}` (record schema `concept`), not plain URIs.
- The Docker stack image of 2026-11-12 answered 500 on records pages (`KeyError 'root_class'`, older than the data); not changed here.

## Review
2026-11-27, Claude (same session as the implementation, on the human's request; not the fresh session the checklist asks for).
Diff: the files of this package. Checks 1–13:
- F1 (check 11, fixed): `adopt_projects.py` moved any non-documentation project into the organisation, also one with entries in a
  derived namespace, so every address would have changed. Now refused for any project with entries and `namespace` None; test
  `test_a_project_with_entries_moves_only_with_its_own_namespace` fails on the old code.
- F2 (check 4, fixed): the admin check queried `OrganisationMembership` itself; now `OrganisationPermissions.can_manage` (a site
  admin passes too, as everywhere else).
- Check 7: no ORCID iD or other personal data in the repository (the Makefile takes it as a parameter).
- Check 3, 5, 6, 8–10, 12, 13: nothing found (no new entity or field, no endpoint, no parser change, no UI text).
Seams looked at: `UriBuilder.namespace` / organisation segment, `ProjectService.create` (`_organisation`), `FallbackOwners`.
Verdict: pass.
