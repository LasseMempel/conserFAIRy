# WP-144: Ontology checks against CIDOC CRM

Status: done

Tier: strong +review   ·   Depends on: WP-120, WP-132   ·   Size: M (one commit series)

## Goal
An ontology that builds on CIDOC CRM shows warnings (never blocks) for a class without a CRM superclass, a property without a CRM
superproperty and a term property not under a CRM property whose value is a term class (ADR-0029 § 7 as amended 2026-11-17);
aligned entries get no hint; other ontologies get none.

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 2, 4, 7; `backend/core/services/release_chain.py` (`ReleaseChain`,
`ancestors`); `backend/core/services/property_candidates.py` (`is_term`); `backend/core/services/naming_properties.py` (`CRM`);
`backend/core/api/resources.py`; `frontend/src/components/ontology/class-browser.tsx`; `frontend/src/components/ontology/property-table.tsx`;
`frontend/src/components/resources/resource-detail.tsx`.

## Seams
- Live chain: the checks read the project's own live resources plus its `Project.imports` releases; `ReleaseChain` gets a
  constructor for that (`ReleaseChain.live(project, user)`) instead of a second walker; `tests_release_chain.py`.
- Visibility: an import the user cannot read is skipped (as today), so its classes count as "outside CRM" only if CRM itself is not
  readable; CRM seeds are public.
- Cache: the result changes with `Project.revision` (ETag, ADR-0015); the frontend query is invalidated with the resource lists.
- Frozen and imported foreign ontologies: same endpoint, read-only display (ADR-0029 § 7 "only in their report").

## Tasks
1. `ReleaseChain.live(project, user)`.
2. `OntologyChecks` (`core/services/ontology_checks.py`): active only when the chain contains a release of the CRM namespace
   (`naming_properties.CRM`); per own class/property: `ontology.no_crm_superclass`, `ontology.no_crm_superproperty`,
   `ontology.term_property_unaligned` (range is a term class, `is_term`, and none of its CRM super-properties has a term class as
   value: `P2_has_type`, `P45_consists_of` → `E57_Material`, `P32_used_general_technique`, … are fine);
   deprecated and reused elements are skipped.
3. `GET /api/projects/{slug}/ontology-checks` → `{active: bool, items: [{local_id, code}]}` (ADR-0027 codes), ETag by revision.
4. UI: a warning badge with the plain-language text on the entry in the class list, the property table and the detail panel; a
   count above the views ("3 hints"); no badge when `active` is false.
5. i18n de + en; tier-1 no-technical-text test (texts say "CIDOC CRM", no codes); `docs/STATUS.md` (Ontology editor line),
   `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- In an ontology built on CRM, a new class without "is a kind of" shows the hint; giving it `E22` removes it.
- A property whose value is a term class and that is under `P45_consists_of` shows no hint; one under `P3_has_note` (a text value)
  shows the term hint.
- KuR shows exactly two hints, both "no CRM superproperty": `kur:ansprechperson` and `kur:hatArbeitsaufwand` leave CRM on
  purpose (their comments say why); no seed change (D4, amended 2026-11-17).
- An ontology without CRM in its chain shows no hints.

## Tests required
pytest `core/tests_ontology_checks.py`: each code, transitive superclasses through CRMsci, deprecated skipped, no CRM → inactive,
cycle in imports; permission test (public: anonymous allowed; private: non-member 404) and sweep entry. vitest: badges, count,
inactive state, no-technical-text.

## Out of scope
Fix-it actions ("add a CRM superclass" button), checks in the import dry run, checks on forms.

## Review focus
Bounded work per request (one chain build, no per-element queries); visibility of imports.

## Decisions
Decided by the human 2026-11-17:
- D1: `strong+review`, one M package (API + hints).
- D2: Hints on the entries themselves (list, table, detail) plus a count; no separate report page; never blocks saving.
- D3: Term check per amended ADR-0029 § 7: under any CRM property whose value is a term class, not only `P2_has_type`.
- D4 (during implementation): the two deliberate KuR exceptions keep their hint; the acceptance criterion is amended, the seed stays.
- D5 (during implementation): the CRM family counts as aligned: a superclass or superproperty under `http://www.cidoc-crm.org/`
  (CRM, CRMsci, CRMinf, CRMdig, CRMarchaeo, CRMtex). The checks switch on only when the chain holds the CRM release itself.

## Human steps
none

## Result
- `ReleaseChain.live(project, user)`: an unsaved `Release` holding `ReleaseService.snapshot(project)`, walked as usual (never
  stored). `PropertyCandidates(release, user, chain=)` reuses a built chain (`is_term`, `superclasses`).
- `OntologyChecks` (`core/services/ontology_checks.py`): CRM is recognised by the release's ontology IRI (`snapshot.project.uri`),
  since frozen imports keep URIs and store no namespace; the ontology itself being CRM switches it off. At most one code per entry:
  no CRM superproperty wins over the term check. Reused copies = `origin=reused` + absolute local id (as `ResourceService._foreign`).
- `GET /api/projects/{slug}/ontology-checks` (in `core/api/resources.py`): ETag = slug, revision, built-on release ids (adding an
  import does not move the revision) and the caller (readable imports decide the chain). Queries stay constant (test: ≤ 10 for 20
  classes with an import cycle).
- UI: `useOntologyChecks` (`hooks/use-ontology-checks.ts`), `CheckHint`/`CheckCount` (`components/ontology/check-hint.tsx`);
  `ResourceTree` gained a `badge` prop; refetched through `invalidateResources` and after "add another ontology".
- The shipped frozen extensions show hints in their own project (CRMsci 43, CPM 169: CPM is not under CRM at all), per ADR-0029 § 7
  "only in their report".
- Tests: `core/tests_ontology_checks.py` (incl. KuR), `core/tests_release_chain.py` (live chain),
  `components/ontology/check-hint.test.tsx`; sweep covers the new operation automatically.

## Review
- 2026-11-17, reviewer: Claude (Opus 5.5), fresh session, checklist 1–12 on `reviewed..HEAD`.
- Scope, acceptance criteria and tests: met (`tests_ontology_checks.py` incl. KuR, cycle, unreadable import, ETag, permissions;
  `check-hint.test.tsx`).
- Finding 1 (small, fixed): `OntologyChecks.__init__` built `ReleaseChain.live` (the full live snapshot) for **every** project
  before `active` said no; the endpoint is public, so an anonymous call on a large public documentation project read all its
  records for an empty answer. The chain and candidates are now lazy and only built for ontologies
  (`ontology_checks.py`); test `test_other_kinds_read_nothing` (0 queries, fails on the old code).
- ETag: slug, revision, import ids and caller. An import's visibility is not in it; not a finding: the hints only name own
  entries, so a stale copy shows no data of the import, and the next edit moves the revision.
- UI: hints in plain words ("CIDOC CRM", no codes); badges only when `active`.
- Verdict: **pass** (after the fix).
