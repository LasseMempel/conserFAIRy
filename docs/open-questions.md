# Open questions

Status: `open` = needs a human decision; `spike` = answered by a work package; `verify` = check, then close; `decided` = closed.

| ID | Question | Status | Needed for |
|---|---|---|---|
| Q1 | Base namespace. Decided: `https://www.w3id.org/conserfairy/{slug}/`, lowercase (ADR-0002). | decided | WP-012 |
| Q2 | w3id registration and maintenance. Decided: LEIZA Scientific IT maintains the namespace. | decided | before first public export |
| Q3 | Hosting: Debian host, domain, reverse proxy, PostgreSQL inside Compose or external, backup policy. | open | WP-002 production profile |
| Q4 | Site admin concept: who is superuser; fallback owner for abandoned projects. | open | WP-010 |
| Q5 | Public contributions: rate limiting/abuse handling for logged-in contributors on public projects. | open | WP-050 |
| Q6 | Legal pages: imprint and privacy notice (ORCID login, stored email). | open | before public launch |
| Q7 | Email from ORCID: allauth reads it from the public ORCID record, so it exists only if the user made it public; otherwise signup stops (`email*`) and the SPA shows a workaround page. Plan: make email optional (WP-004). | decided | WP-004 |
| Q8 | RJSF with shadcn theme vs own renderer for nested forms. | spike | WP-019 |
| Q9 | SHACL/JSON Schema generation. Decided: own generators with rdflib, validation with pyshacl (ADR-0019). | decided | WP-017 |
| Q10 | Getty SPARQL adapter: latency, rate limits, mapping of Getty's SKOS-XL/GVP model to `ConceptRef`, lazy tree loading, branch search. | spike | WP-061 |
| Q11 | Where do the KuR columns (Verpflichtungsgrad, Wiederholbar, Vokabularempfehlung, `tree`, `type`, `unit`) live? Decided: in the profile, not in the ontology (ADR-0008). | decided | WP-016 |
| Q12 | Model per tier. Decided: the human picks per package and compares outcomes while working. | decided | – |
| Q13 | Who may register vocabulary sources? MVP: admins only. Revisit if project owners need their own SPARQL/JSKOS endpoints. | open | WP-060 |
| Q14 | Which licenses count as open (definitions may be copied, no publish confirmation needed)? Can adapters read license info reliably (Getty ODC-By, DANTE per vocabulary)? Attribution text format in exports (ADR-0009). | open | WP-062 |
| Q15 | Which DCAT profile (DCAT-AP, NFDI4Objects convention) must the dataset description follow for harvesting? | open | WP-068 |
| Q16 | CIDOC CRM / CRMsci RDFS files for the MVP (labels of `crm:` terms in profiles)? Which versions (CRM 7.1.x, CRMsci 2.x)? Without them CRM terms show local names. | open | WP-015 |
| Q17 | Login for the MVP. Decided: ORCID sandbox; production ORCID later, needs the hosting address for the redirect URI (Q3). | decided | WP-026 |
| Q18 | Seed thesaurus. Decided: both — `uploaded` (canonical URIs, bindable in profiles; MVP, preinstalled as public seed) and a derived native copy for editing (WP-039). | decided | WP-014 |
| Q21 | Editing the thesaurus with its existing URIs in the app? Decided: no — it is maintained in the VZG DANTE vocabulary server; the app reads it (uploaded dump in the MVP, `jskos` adapter later, WP-060). | decided | WP-060 |
| Q19 | Profile ownership. Decided: profiles are their own projects, reusable and derivable (ADR-0019). | decided | WP-016 |
| Q20 | Licenses of the seeds: thesaurus and ontology state CC BY 4.0 in the files; the shapes file has none yet (add it to the profile header). | verify | WP-016 |
| Q22 | The domain model lists `User.orcid`/`display_name`; WP-010 reads the ORCID iD from allauth's `SocialAccount` instead of a custom user model. Switch to a custom `AUTH_USER_MODEL` before production data exists (needs a DB reset), or keep the social account as the source? | open | before WP-004 |
| Q23 | Upload intents are only partly defined. Specified today: (a) `uploaded` = read-only dump with original URIs, used as is (bind in profiles); (b) derive = copy into a native project with new notations/URIs and `skos:exactMatch` to the original (ADR-0002, Q18); (c) own CSV tables → native `staging`, notations kept. Undefined: continue editing one's **own** RDF vocabulary or ontology while keeping its URIs (own namespace, or an app export re-imported); and whether an ontology file of one's own may be edited instead of extended (ADR-0014 makes every imported ontology an immutable base release). Until decided, `uploaded` projects stay read-only for resource writes (not yet enforced in the resource API). | open | before WP-014 |
