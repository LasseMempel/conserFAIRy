# Open questions

Status: `open` = needs a human decision; `spike` = answered by a work package; `verify` = check, then close; `decided` = closed.

| ID | Question | Status | Needed for |
|---|---|---|---|
| Q1 | Base namespace. Decided: `https://www.w3id.org/conserfairy/{slug}/`, lowercase (ADR-0002). | decided | WP-012 |
| Q2 | w3id registration and maintenance. Decided: LEIZA Scientific IT maintains the namespace. | decided | before first public export |
| Q3 | Hosting: Debian host, domain, reverse proxy, PostgreSQL inside Compose or external, backup policy. | open | WP-002 production profile |
| Q4 | Site admins. Decided (2026-11-09): site admins are Django superusers, created per instance with `createsuperuser` (recommended 2–3, no limit in code); they can see and manage every project. One owner per project is enough; the last owner cannot leave (enforced); no automatic promotion. Abandoned projects: admins transfer ownership (WP-055). | decided | WP-026, WP-055 |
| Q5 | Public contributions: rate limiting/abuse handling for logged-in contributors on public projects. | open | WP-050 |
| Q6 | Legal pages: imprint and privacy notice (ORCID login, stored email). | open | before public launch |
| Q7 | Email from ORCID: allauth reads it from the public ORCID record, so it exists only if the user made it public; otherwise signup stops (`email*`) and the SPA shows a workaround page. Plan: make email optional (WP-004). | decided | WP-004 |
| Q8 | Form renderer. Decided (2026-11-09): own renderer over the generated schemas (react-hook-form, ajv, shadcn components); spike `docs/spikes/wp-019.md`, ADR-0003. | decided | WP-024 |
| Q9 | SHACL/JSON Schema generation. Decided: own generators with rdflib, validation with pyshacl (ADR-0019). | decided | WP-017 |
| Q10 | Getty SPARQL adapter: latency, rate limits, mapping of Getty's SKOS-XL/GVP model to `ConceptRef`, lazy tree loading, branch search. | spike | WP-061 |
| Q11 | Where do the KuR columns (Verpflichtungsgrad, Wiederholbar, Vokabularempfehlung, `tree`, `type`, `unit`) live? Decided: in the profile, not in the ontology (ADR-0008). | decided | WP-016 |
| Q12 | Model per tier. Decided: the human picks per package and compares outcomes while working. | decided | – |
| Q13 | Who may register vocabulary sources? MVP: admins only. Revisit if project owners need their own SPARQL/JSKOS endpoints. | open | WP-060 |
| Q14 | Which licenses count as open (definitions may be copied, no publish confirmation needed)? Can adapters read license info reliably (Getty ODC-By, DANTE per vocabulary)? Attribution text format in exports (ADR-0009). | open | WP-062 |
| Q15 | Which DCAT profile (DCAT-AP, NFDI4Objects convention) must the dataset description follow for harvesting? | open | WP-068 |
| Q16 | CIDOC CRM / CRMsci in the MVP? Decided (2026-11-09): no. CRM is an ordinary ontology (nothing special in the app); `crm:` terms show local names and `owl:imports` of CRM are reported as unresolved. Later: the current CRM version from a remote source (WP-067) and adding CRM classes/properties in the ontology builder (WP-053). | decided | WP-015 |
| Q17 | Login for the MVP. Decided: ORCID sandbox; production ORCID later, needs the hosting address for the redirect URI (Q3). | decided | WP-026 |
| Q18 | Seed thesaurus. Decided: both — `frozen` (canonical URIs, bindable in profiles; MVP, preinstalled as public seed) and a derived native copy for editing (WP-039). | decided | WP-014 |
| Q21 | Editing the thesaurus with its existing URIs in the app? Decided: no — it is maintained in the VZG DANTE vocabulary server; the app reads it (frozen dump in the MVP, `jskos` adapter later, WP-060). Writing back to DANTE through its ingestion API with a user's key is a late, optional backlog item (needs its own ADR, see ADR-0020). | decided | WP-060 |
| Q19 | Profile ownership. Decided: profiles are their own projects, reusable and derivable (ADR-0019). | decided | WP-016 |
| Q20 | Licenses of the seeds. Decided (2026-11-09): all three are CC BY 4.0; the shapes file states it in its profile header once that header exists. | decided | WP-016 |
| Q22 | User model. Decided (2026-11-09): custom `AUTH_USER_MODEL` with `orcid`/`display_name` filled from the ORCID login; ORCID stays the only login route (WP-005). | decided | WP-005 |
| Q23 | Upload intents. Decided (ADR-0020): three questions in order — frozen or editable; continue own work or reuse as new work; namespace (conserFAIRy or own) for reused work. Modes `new`/`frozen`/`continued`/`reused`; reused concepts get new URIs + `exactMatch`, reused ontology elements keep theirs; published = contained in a release. | decided | WP-027, WP-014 |
| Q24 | May `Project.namespace`/`uri` change after creation? Decided: on create and update, owner only, until the first release; `namespace` also locked once minted resources exist (WP-027). | decided | WP-027 |
| Q25 | Release version format. Decided: free text, 1–50 characters, letters/digits/`.`/`-`, starting with a letter or digit (WP-013). | decided | WP-013 |
| Q26 | `ConceptScheme.subject` = keywords as language strings (lang lists); creator/contributor/publisher = `{orcid?, name}` (registry kind `agent`). Decided (2026-11-09). | decided | WP-027, WP-014 |
| Q27 | Import strictness. Decided (2026-11-09): invalid content rejects the whole file with all errors; only literals in web-link properties (e.g. `rdfs:seeAlso` text instead of an IRI) are dropped and reported (WP-014). | decided | WP-014 |
| Q28 | Seeds and profile paths. Decided (2026-11-09): the seeds are generated by `fixtures/build/build.py` from the KuR mapping CSV; the ontology stays free of form details (no sub-properties per field; the CRM modelling is tentative and will be redone). The profile model is relaxed instead: a path step may be inverse and may be qualified by a class, so the generated shapes (`sh:inversePath`, `sh:qualifiedValueShape`, several shapes per path) can be imported (details when WP-016 is prepared). Ontology import accepts missing `rdfs:domain`/`rdfs:range` (listed in the report). | decided | WP-015, WP-016 |
| Q29 | Vocabulary sources. Decided (2026-11-09): the `internal` source of a vocabulary project is created by explicit service calls (project create, importers), not by a signal; it is searchable exactly when its project is readable (public: everyone, private: members only; a binding never grants access); label search uses PostgreSQL `pg_trgm` (fuzzy matching). Bindings are resolved by scheme URI to a source; remote kinds (`jskos`, `sparql`) are code in the repo, their endpoints are `VocabularySource` rows added by site admins. | decided | WP-018, WP-016 |
| Q30 | WP-018 task 4 asked to fill the binding hook of `RecordValidator`, which only WP-017 creates (WP-018 does not depend on it). Resolved: WP-018 provides `BindingChecker` (warnings per ADR-0017); WP-017 wires it into `RecordValidator`. Also decided by the agent within Q29 (please confirm): remote sources are usable by logged-in users only (each use is an outbound request), disabled sources only by site admins. | verify | WP-017, WP-060 |
