# Backlog

Ideas without a roadmap row (moved from `docs/roadmap.md` 2026-11-13). Not read by default: open this file only in a Prepare
step that turns an idea into roadmap rows; then move the idea's text into the package and its questions back to `docs/open-questions.md`.

## Ideas
**Classes page toolbar like the Records page** (WP-237 out of scope, 2026-11-27): the data model's classes page still has "Builds on",
the filters, "Download all" and "New class" above the graph, so its window-high graph reaches below the fold. Same pattern as WP-237:
switch and actions into `TabActions`, filters into the graph overlay or the side panel.

**App sidebar state after a reload** (seen in WP-235, 2026-11-27): the `sidebar_state` cookie is written but never read; `AppLayout`
always starts with the sidebar open, so a closed sidebar opens again after a reload. Read the cookie as the initial state, or stop
writing it.

**Vocabulary graph** (WP-192 draft, dropped from the queue 2026-11-26, human: "vocabularies might really not need it"): terms as
nodes on the shared graph component, a third view next to table and tree. Once WP-042 draws any resource graph by one rule
(lines = every property whose value is a resource: broader, related, matches), it is a switch for vocabularies, started on the
selected term or the top terms at depth 1 (never all 1024 thesaurus terms). The draft is in git history (`docs/work-packages/WP-192-vocabulary-graph.md`).

**Adopt shadcn's `cn` package** (human 2026-11-25): the shadcn registry now ships components with `import { cn } from "cn"` and the
npm package `cn` (shadcn-ui/cn, a compiled replacement for `clsx` + `tailwind-merge`), so every `npx shadcn add` installs it and the
import has to be pointed back at `@/lib/utils` by hand (WP-191). Adopt it in one small package: `lib/utils.ts` re-exports `cn` from
the package (or every import moves to it), `clsx` and `tailwind-merge` go if nothing else uses them; new components then fit unedited.
**Generic record names and identifiers** (human 2026-11-24; ADR-0029 § 8 stays until then): today a record's name and identifier come
from CRM's `P1_is_identified_by` → `E41`/`E42` pattern (`NamingProperties`). Generic options: a site list of naming properties
(`rdfs:label`, `skos:prefLabel`, `schema:name`, `foaf:name`, `dcterms:title`) and identifier properties (`dcterms:identifier`,
`schema:identifier`, `adms:identifier`, CRM's pattern kept as one entry), like the term-class setting of § 4; or marking one field per
class form as "the name" / "the identifier" in the form designer.
**Generic ontology checks** (human 2026-11-24, after WP-208 removed the CRM checks): hints that work for any built-on model, e.g. an own
class or property without a parent in any model the ontology builds on; only in a report, never while editing (Q134).
**Fitting "More properties" in the form designer** (human, 2026-11-24, from WP-159 D4): hide an inherited property when the data model
has its own sub-property of it for the class (e.g. `P129` behind `kur:betrifftObjekt`), and list first the inherited properties whose
value class has a matching class in the data model (nothing hidden: `P3`, `P2` point to text and terms). Backend (`PropertyCandidates`).
Polyhierarchy, SkoHub export, more tree visualizations, ORCID profile data,
further adapters (Wikidata, GND), owner-registered sources, real-time co-editing (not planned),
URI-pattern dialog for new elements (ADR-0020), writing back to DANTE through its ingestion API with a user's key (needs its own ADR; Q21),
welcome area for visitors and an interactive tutorial that guides new users through documenting, defining a form and the
vocabularies (inclusion; human, 2026-11-10), documentation package upload (one zip with vocabularies, ontology and profile in one transaction; dropped from the MVP 2026-11-10, Q35),
**Same-as chains and merged views** (human, 2026-11-17, from WP-140): following chains of `owl:sameAs` across projects, showing
what a thing is transitively the same as, and merged views belong to the triple store (Oxigraph read model, ADR-0001) and reasoning,
not to the entry pages (ADR-0028 § 11 amended).
**FrankenOnt**: load an existing ontology (e.g. CIDOC CRM, uploaded or via WP-067) side by side with the own ontology project and drag & drop
classes and properties into it (reused elements keep their canonical URIs, ADR-0020; counterpart of Frankenvok, WP-065; builds on WP-053/054).

**Semantic enrichment** (human, 2026-11-11; open questions Q60–Q67; order: record import → rules → extraction):
- **Record import**: records from RDF (validated against the pinned shapes; roadmap row 145). CSV is decided in ADR-0030 (rows 041,
  138, 164, 165, column mapping in 165).
- **Text extraction** (NER, entity linking, relation extraction into nested records): the profile's JSON Schema is the extraction
  target, help texts are the field instructions, bindings give the linking candidates. Results are proposals a human accepts, never
  direct writes (Q62). Users plug in an OpenAI-compatible endpoint with their own token (Q61); local models through the same interface
  (e.g. Ollama, vLLM); transformers.js with domain models in the browser for single-record assistance (data stays on the device),
  not for bulk.
- **Inference rules**: SHACL-AF rules (`sh:TripleRule`, `sh:SPARQLRule`; pyshacl `advanced=True`) shipped in the profile's SHACL file,
  plus checks as `sh:sparql` constraints (warn only, ADR-0010). Generic rules driven by typed concept relations in the vocabulary, e.g.
  treatment concept → condition / damage phenomenon it addresses ("cleaned ⇒ was soiled before"; Q65). Inferred facts derived per
  revision, never stored as user data (Q63); rules run in memory on a bounded graph with a timeout.
- **Machine provenance**: every inferred or AI-proposed value carries a W3C Web Annotation with a machine agent as creator
  (`prov:SoftwareAgent` / `as:Application`, model or rule, time, confidence, source passage via `oa:TextQuoteSelector`); acceptance by
  a person keeps the machine agent as generator (Q67).
- **Internal data and export variants**: private projects may hold sensitive data; fields (profile) or records marked internal are left
  out of the public export variant, the public view, and anything sent to an AI endpoint (Q60).
- **LIDO export**: LIDO 1.1 XML (XSD-validated) from records via a CRM → LIDO mapping, selectable LIDO profiles, a conservation
  subprofile derived from the KuR ontology once it is stable; spike first: map `fixtures/examples/kur-example.json` by hand and list the
  gaps (Q66). Depends on the internal-data variants.

**Places, images and vision** (human, 2026-11-11; open questions Q68–Q73):
- **Places and maps**: OpenStreetMap data with MapLibre GL or Leaflet (no Google Maps: terms and consent); places as CRM `E53 Place`
  with WKT via `P168`, GeoSPARQL (`geo:hasGeometry`/`geo:asWKT`) in exports; named places linked to GeoNames, Wikidata, Getty TGN
  (WP-061), GND; a place picker = vocabulary picker with a geo source and a map. Sensitive locations (depots, find spots) coarsened or
  left out in public exports (Q60, Q68).
- **Images**: phase 1 linked image URIs and consumed IIIF manifests/canvases shown in an IIIF viewer (Mirador, Tify, OpenSeadragon);
  phase 2 own uploads in S3-compatible storage with an optional own IIIF image server (Cantaloupe or IIPImage) as a Compose service
  (tier `review`: image parsing, size, EXIF/GPS stripping, rights per image). Concept images (`schema:image`/`foaf:depiction`) use the
  same path (Q69).
- **Image regions and vision models**: regions as Web Annotations on IIIF canvases (`FragmentSelector`/`SvgSelector`), one model with
  machine provenance (Q67); click-to-segment with Segment Anything in the browser (transformers.js, SlimSAM); labels and descriptions
  from a vision model behind the OpenAI-compatible endpoint (Q61); results are proposals by a machine agent (Q70).
- **Damage mapping**: conservators draw areas on an object image and type each with a damage phenomenon concept (vocabulary,
  `kur:Schaden`); combines images, regions, vocabulary and segmentation. The human-made areas are later training data for
  domain-specific detection models (Q70).
- **Object timeline**: the life of an object as a timeline of events, interventions and condition states (event-centric CRM; built
  from records, no new data).
- **Voice input at the workbench**: dictation (Whisper; in the browser via transformers.js, or the OpenAI-compatible endpoint) feeding
  the text extraction; audio is not stored (Q71).
- **Semantic search**: embeddings for records and concepts (pgvector, new dependency), search by meaning next to pg_trgm; later
  questions in natural language over a project, answered through safe query builders, never by running generated SPARQL (ADR-0018; Q72).
- **Reconciliation API**: the W3C Entity Reconciliation API for public vocabularies, so OpenRefine and other tools can link to our
  concepts; also usable by our own CSV import (Q73).
- **Visual overhaul after a survey of similar tools** (human 2026-11-30, after some functional batches): walk through Protégé,
  X3ML/xTree, WissKI, Omeka S, ResearchSpace and SkoHub pages, note per tool the user-facing functions and screen patterns that fit
  our journeys (vocabulary, data model, form, documentation, publishing), and decide which ideas to reuse; then one coordinated
  overhaul batch (theme, layout, navigation) instead of piecemeal changes. Goes with WP-174 (journeys) and WP-175 (wording).
- Not planned (human, 2026-11-11): 3D models, RTI and multispectral imaging, analysis data (XRF spectra), environmental sensor time
  series; data volumes beyond what the app can handle.

## Workflow ideas (how agents work on this repo, not app features)
- **Tiered agents across tools**: Q186.
- **Lighter Prepare and Approve** (human 2026-11-30): Prepare drafted by a subagent (package files, size check, split), the
  coordinator only presents the decision list; the list is also written to one file (`docs/decisions-pending.md`) where the human can
  answer inline; Approve (writing answers into packages, open questions, ADRs, `Status: ready` where the human said so) by a subagent
  that reads that file. The next batch can be prepared while the current one is implemented when it does not touch the same packages.
- **Agent coordination dashboard** (human 2026-11-30, homelab, all projects): one page, remotely reachable, showing per project the
  running batch, each package's status, and every blocker waiting for the human; the human answers there, the answer lands in the
  repo (the decisions file above, a commit), and the waiting agent picks it up and continues when no question is left. Builds on
  the decisions file and the report format of AGENTS.md § Running a batch with subagents.

## Open questions of backlog ideas

| ID | Question | Status | Needed for |
|---|---|---|---|
| Q60 | Sensitive data in private projects and public export variants (as in typical LIDO portal exports): where is "internal" marked (field in the profile as `cfy:` annotation with SHACL round trip, single record, single value), and what does it hide (public view, exports, resolver, SHACL report, AI requests)? Also legal side (privacy notice, Q6). Recommendation: field flag in the profile plus a record flag; exports offer "complete (members)" and "public"; internal values never leave the instance. | open | backlog: semantic enrichment |
| Q61 | AI endpoint: OpenAI-compatible base URL + token per user, per project or per instance; how tokens are stored (encrypted, key from `.env`); outbound requests to user-chosen hosts (SSRF, private networks — but local servers like Ollama are exactly that); owner opt-in per project before record data is sent. Recommendation: instance admin may preconfigure endpoints (incl. local), users add their own token per project, encrypted at rest, owner opt-in, private address ranges only for admin-configured endpoints; needs an ADR (outbound requests, ADR-0018), tier `review`. | open | backlog: semantic enrichment |
| Q62 | Where extraction results land: new draft records, or change suggestions (WP-051) on existing records? Recommendation: new records as drafts with per-value annotations (no dependency on WP-051); proposals for existing records as change suggestions once WP-051 exists. | open | backlog: semantic enrichment |
| Q63 | Inferred facts: stored or computed, and how they appear. Recommendation: computed per `Project.revision` (cached), never stored as user data; exports put them in a separate named graph (or flag them per statement, Q67); the UI shows them as "concluded", never editable. | open | backlog: semantic enrichment |
| Q64 | Who writes inference rules and where: SHACL file only (profile import/export, ADR-0019) or a rule editor in the UI? User-written SPARQL is code: limits, timeouts, review. Recommendation: file only at first; few generic rules fed by vocabulary relations (Q65) instead of many hand-written ones. | open | backlog: semantic enrichment |
| Q65 | Typed concept relations for rules: the thesaurus has treatment concepts (e.g. Nassreinigung) and concepts for physical object condition ("… (Objektzustand)") and damage phenomena ("… (Schadensphänomen)", typed via P2 on `kur:Zustand`/`kur:Schaden`, both E3). A relation "treatment addresses condition/damage" lets one generic rule infer the earlier condition state. Which property (not `skos:related`: symmetric and untyped; an own `cfy:`/KuR property or a CRM-based pattern), stored on concepts in the vocabulary project (registry, ADR-0012/0016, domain model change), and how inferred condition states get stable IRIs (derived from intervention + concept, so reruns create no duplicates)? Recommendation: own typed property in the vocabulary, deterministic IRIs. | open | backlog: semantic enrichment |
| Q66 | LIDO export: LIDO version (1.1), which LIDO profiles to offer first (e.g. a portal profile), where the CRM → LIDO mapping lives (per profile as `cfy:` annotations, or a separate mapping file), how conservation data (interventions, condition) maps (events with event type, description sets), new dependency for XSD validation (`lxml` or `xmlschema`). Recommendation: spike with the KuR example record before any package; conservation subprofile after the KuR ontology leaves draft. | open | backlog: semantic enrichment |
| Q67 | Provenance model for machine-made values: Web Annotation (`oa:Annotation`, creator a `prov:SoftwareAgent`/`as:Application`, `oa:TextQuoteSelector` for the source passage) — how is the annotated statement targeted (RDF 1.2 triple terms/reifiers, named graph per run, or record path + value in the app model), which confidence property, and new domain-model entities (extraction run, annotation)? Recommendation: decide together with Q62/Q63 in one ADR before the first package. | open | backlog: semantic enrichment |
| Q68 | Maps and places: tile source (public OSM tiles do not allow heavy use: a provider, or own tiles), map library (MapLibre GL vs Leaflet, new dependency), place model (CRM `E53 Place` + `P168` WKT, GeoSPARQL in exports), place sources (GeoNames, Wikidata, TGN, GND: which first), and how sensitive coordinates are treated in public views and exports (coarsen to a region, or leave out; Q60). Recommendation: MapLibre with a configurable tile URL, CRM + GeoSPARQL, Wikidata/GeoNames first, coordinates of fields marked internal left out, others coarsened on request. | open | backlog: places, images and vision |
| Q69 | Images: linked URIs (link rot, hotlinking), IIIF (store manifest/canvas URI only) or own storage; storage backend (S3-compatible, e.g. MinIO), own IIIF image server; upload security (size, decompression bombs, EXIF/GPS stripping); rights per image while ADR-0009 sets license per project; new domain-model entity for images (and for concept images, `schema:image`/`foaf:depiction`). Recommendation: phase 1 linked URIs + IIIF, no storage; phase 2 own uploads, needs an ADR and a domain-model entity. | open | backlog: places, images and vision |
| Q70 | Image regions, damage mapping and vision models: region selectors (`FragmentSelector` for rectangles, `SvgSelector` for polygons) on IIIF canvases or plain images; how a region relates to a record value (e.g. one `kur:Schaden` per area); segmentation in the browser (SlimSAM via transformers.js, new dependency) vs server; vision models through the Q61 endpoint; may human-made areas be used as training data (consent, license)? Recommendation: one Web Annotation model with Q67, browser segmentation, training use only with an explicit project opt-in. | open | backlog: places, images and vision |
| Q71 | Voice input: transcription in the browser (Whisper via transformers.js, audio stays on the device, slower) or through the Q61 endpoint (audio leaves the instance); is audio ever stored? Recommendation: browser first, endpoint only with the owner opt-in of Q61, audio never stored, only the transcript as source text of the extraction (Q67). | open | backlog: places, images and vision |
| Q72 | Semantic search: `pgvector` (new PostgreSQL extension and dependency), which embedding model (endpoint of Q61, or a small local model on the server), when embeddings are computed (on write, in a background job), internal values excluded (Q60); questions in natural language must never run generated SPARQL or SQL (ADR-0018). Recommendation: pgvector with embeddings computed in a background job; natural-language questions translated into the existing search/filter API, not into queries. | open | backlog: places, images and vision |
| Q73 | Reconciliation API (W3C Entity Reconciliation): public vocabulary projects only, or also private ones for members with a token; rate limits for anonymous callers (with Q58/WP-080); which matching (pg_trgm, later embeddings, Q72). Recommendation: public vocabularies only, throttled, pg_trgm matching. | open | backlog: places, images and vision |
