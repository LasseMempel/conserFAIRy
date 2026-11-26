# WP-194: Package export (vocabularies, data model, form and records in one download)

Status: draft

Tier: strong+review   ·   Depends on: WP-047   ·   Size: M (one commit series; split from backlog row 047)

## Goal
A documentation project (and each of its releases) downloads as one package with everything its records need to be understood:
the records, the released form (SHACL), the data model release it is built on and the chain below it (OWL), and the vocabularies its
records use (SKOS) (Q42 direction, human 2026-11-17: "SKOS, OWL and SHACL are best used together, so the export includes
everything"). The LOD export model of Q42 is decided and written down (D1–D3).

## Read first
`docs/open-questions.md` § Q42; `docs/work-packages/WP-047-rdf-downloads-for-every-kind.md` § Tasks 1–3;
`backend/core/services/record_export.py` (`RecordExportService`); `backend/core/services/release_chain.py` (`ReleaseChain`);
`backend/core/services/exporters/records.py` (module docstring: MVP model); `docs/adr/0025-platform-uris-versions-and-upgrades.md`
§ B2, B4, B6.

## Seams
- Writers of 036/179/047 are reused per part; the package only collects releases and names the graphs: no new RDF writing.
- Which releases: the pinned profile release, its ontology release, `ReleaseChain` below it (unreadable releases skipped, as the
  chain does), the latest release of every vocabulary bound in the form or used by a record value (ADR-0025 B4/B6).
- Permission: every included project goes through the reader's visibility (`visible_projects`); a private part the reader cannot
  read is left out and named in the manifest (D4), never included.
- Size: CRM chain in every KuR package (~1–2 MB Turtle); cached after the permission check, per project state and reader visibility.

## Tasks
1. `core/services/exporters/package.py`: collects the parts; writes one TriG/JSON-LD dataset with a named graph per part (D2),
   graph name = the release's version IRI (ADR-0025 B2), plus a manifest graph (`dcat`-free: `dct:hasPart`, titles, versions,
   licences; D3).
2. API: `GET /api/projects/{slug}/package?format=trig|jsonld` and `…/releases/{version}/package` (documentation projects only).
3. Frontend: "Download everything" in the records page's and each release's download menu.
4. Q42 answer to `docs/archive/decided-questions.md`; ADR (new, D5) if the human wants the LOD model recorded as an ADR;
   `docs/STATUS.md` (exports line), `CHANGELOG.md`.

## Acceptance criteria
- The KuR example package parses as one dataset with named graphs for the records, the KuR form release, the KuR data model release,
  each CRM release in its chain and the thesaurus.
- A part the reader cannot read is missing and listed as missing in the manifest.

## Tests required
Package parts for a small chain (records → form → ontology → base ontology, one vocabulary); named graph names = version IRIs;
private part left out; permission tests (viewer allowed, stranger 404, anonymous public allowed); formats parse.

## Out of scope
Inferred statements (WP-143). DCAT dataset description (WP-068). A ZIP of separate files (D2 (b)).

## Review focus
No private release leaks through the chain or the vocabulary list (`visible_projects` for each part); cache key includes the
reader's visibility.

## Decisions
- D1 **Q42: inline parts (sections) as blank nodes or minted URIs?** **Recommendation: keep typed blank nodes** (MVP, WP-025): parts
  have no address of their own (ADR-0028: only records do); records are URIs already.
- D2 **Package format.** (a) one RDF dataset (TriG / JSON-LD) with a named graph per release; (b) a ZIP of one file per part.
  **Recommendation: (a)**: one file, standard, graph names cite the exact versions.
- D3 **Manifest.** **Recommendation:** a small manifest graph (`dct:hasPart` per part with title, version, licence, version IRI);
  DCAT waits for Q15/WP-068.
- D4 **Unreadable parts.** **Recommendation:** left out and named (title only if visible, else "a private part") in the manifest.
- D5 **ADR for the LOD export model.** **Recommendation: yes, short** (D1–D3), since exporters, the resolver and WP-143 follow it.
- D6 **Decided (human 2026-11-25): not in RDF everywhere**; Q42 (D1–D3) is decided on its own later, then 194 gets a queue line.
- D7 **Q165: own vs foreign in frozen projects** (retargeted here 2026-11-26, human): frozen imports store no namespace, so the
  ADR-0032 rule would make all their entries foreign; the OWL export treats them as own and omits the namespace, the vocabulary
  export writes the conserFAIRy one. Proposal (Q165): frozen imports store the detected namespace, one `is_own` rule for all
  modes, both exports write the stored namespace only. To decide at this package's Prepare.

## Human steps
Decide Q42 (D1–D3).

## Result

## Review
