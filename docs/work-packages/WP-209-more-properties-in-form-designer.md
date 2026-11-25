# WP-209: One closed "More properties" in the form designer

Status: done   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: cheap   ·   Depends on: WP-159   ·   Size: S (one commit series; split from WP-159)

## Goal
When a field is added to a class form, the dialog lists the data model's own properties for that class open, and every inherited
property (from the parents of the class in the models it builds on) in one closed group "More properties", instead of one group per
model ("More from CIDOC CRM"). The source model of each row is named in technical details (Q134, ADR-0029 § 3 as amended).

## Read first
`frontend/src/components/profile-editor/candidate-list.tsx` (`CandidateGroupSection`); `frontend/src/components/profile-editor/add-field-dialog.test.tsx`;
`docs/work-packages/WP-159-make-our-own-based-on-this.md` § Decisions D5.

## Seams
- `add-field-dialog.test.tsx` expects "More from CIDOC CRM": rewritten (replaced behaviour, Q134).
- Search opens the group (as today for "More from …"); "Reverse relations" stays its own closed group.
- No API change: the candidates already say which release defines each row.

## Tasks
1. `candidate-list.tsx`: the inherited groups become one closed "More properties", rows sorted by label, source in `TechnicalDetails`.
2. i18n de + en (`moreFrom` → `moreProperties`); `docs/STATUS.md` only if a rule remains; `CHANGELOG.md`.

## Acceptance criteria
- Adding a field to "Objekt" in the KuR form shows KuR's properties open and one closed "More properties" with the CRM ones.
- Typing a search term opens it and shows matching rows.

## Tests required
vitest: one closed group by default, opened by search, source only in technical details, no model name in the group title.

## Out of scope
Filtering or ordering the group by fit (backlog, human 2026-11-24).

## Decisions
None open (human 2026-11-24: "More properties", no filter).

## Human steps
None.

## Result
2026-11-25. `groupCandidates` (`lib/candidate-groups.ts`) puts every non-own forward candidate into one `built-on` group (id
`more`, no title); `CandidateGroupSection` titles it "More properties", sorts it by label (UI language) and each non-own row
gets a closed `TechnicalDetails` with its model and version (`SourceDetails`, beside the row's button, never inside it).
i18n `designer.moreFrom` → `moreProperties`, new `designer.sourceModel`; glossary row updated. Tests rewritten (replaced
behaviour, Q134): `candidate-groups.test.ts` (one group across CRM and CRMsci), `add-field-dialog.test.tsx` and
`class-forms-designer.test.tsx` (group name); new dialog test for one closed sorted group with the model only in technical details.
Note: the glossary lists "property" as not a tier-1 word, while the approved title says "More properties" (kept as decided).
