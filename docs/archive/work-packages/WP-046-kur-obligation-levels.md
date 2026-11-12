# WP-046: KuR seed with four obligation levels

Status: done

Tier: cheap   ·   Depends on: WP-016   ·   Size: S

## Goal
The KuR shapes seed carries the four obligation levels of the original metadata scheme (`mandatory`, `conditional`, `recommended`,
`optional`) instead of mandatory/optional only, so the record form (WP-024) can show the important fields first.

## Read first
`fixtures/build/README.md`; `fixtures/build/build.py` (`annotate`, cardinality hops, the `n.min` rule); `docs/adr/0010-profile-shacl-validation.md`
§ Decision (mapping of obligations to `minCount`/severity); `docs/import-formats.md` § SHACL profile (`cfy:obligation`), § Changes needed in the current seeds.

## Tasks
1. `build.py` reads `fixtures/build/scheme.ttl` (the original metadata scheme, added by the human; `ocmp:JYGNTK` = obligation) with rdflib
   and joins it to `kur-mapping.csv` by `skos:notation` = `notation` (115 of 140 rows match, all scheme concepts are found).
   Mapping: `Pflicht` → `cfy:mandatory`, `bedingte Pflicht` → `cfy:conditional`, `empfohlen` → `cfy:recommended`, `optional`/`optionale`/`(optional)` → `cfy:optional`.
   Rows without a scheme entry (the app's own `+…` nodes and fields) keep `verpflichtend` ja → mandatory, nein → optional.
   A row where both sources exist and disagree (`verpflichtend=ja` but level ≠ `Pflicht`) stops the build with the notation.
2. Cardinality and severity follow ADR-0010: mandatory → `sh:minCount 1` + `sh:Violation`; recommended → `sh:minCount 1` + `sh:Warning`;
   conditional and optional → no `minCount` (conditional keeps its usage note in `sh:description`, as now).
3. Regenerate `fixtures/seeds/kur-shapes.ttl` (and `kur-ontologie.ttl`, which must not change: check with a diff). Bump the profile header
   version to `0.2`; the seed command creates base release `0.2`.
4. Update `fixtures/build/README.md` (new input), `docs/import-formats.md` § Changes needed (remove the obligation point) and the profile
   snapshot test and counts that change (`backend/core/tests_profiles.py` and others).

## Acceptance criteria
- `seed_profile` imports the new shapes without errors; the profile has 40+ mandatory, 26 conditional, 34 recommended fields (counts from the join, plus own rows).
- Export → import round trip (WP-017 test) still yields identical `fields`/`groups`.
- An empty KuR record: one `warning` per mandatory field and one `info` per recommended field (`RecordValidator`).
- `make test` green.

## Tests required
Updated seed snapshot test with the obligation counts; validator test for recommended → `info` on the seed.

## Out of scope
Form rendering of the levels (WP-024), any other mapping change, editing `scheme.ttl`.

## Decisions (2026-11-10, Q40)
The four levels come from `fixtures/build/scheme.ttl` (`ocmp:JYGNTK`), joined by notation; separate package before WP-024.

## Result (2026-11-10)
153 fields: 61 mandatory, 32 conditional, 35 recommended, 25 optional (the scheme's levels plus the app's own rows; split alternatives
add fields). Alternatives, i.e. one mapping row split into several paths or classes, are each not required on their own:
`mandatory` → `conditional`, `recommended` → `optional` (before: all forced to `optional`). `kur-ontologie.ttl` unchanged.

## Review
2026-11-10 · Claude Opus 5.5 (batch WP-046/024/025/045; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
No findings. Re-running `fixtures/build/build.py` as in its README yields the committed `kur-ontologie.ttl` byte for byte and a
`kur-shapes.ttl` isomorphic to the committed one (1976 triples; only blank-node order differs).

Verdict: **pass**.

## Human steps
None (`scheme.ttl` is in place).
