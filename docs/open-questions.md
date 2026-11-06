# Open questions

Status: `open` = needs a human decision; `spike` = answered by a work package; `verify` = check, then close; `decided` = closed.

| ID | Question | Status | Needed for |
|---|---|---|---|
| Q1 | Base namespace. Decided: `https://www.w3id.org/conserFAIRy/{slug}/` (ADR-0002). Remaining detail: exact casing of the registered path (lowercase recommended, w3id matching is case-sensitive). | decided | WP-012 |
| Q2 | w3id registration: which institution/maintainers (more than one person) hold the namespace? | open | before first public export |
| Q3 | Hosting: Debian host, domain, reverse proxy, PostgreSQL inside Compose or external, backup policy. | open | WP-002 production profile |
| Q4 | Site admin concept: who is superuser; fallback owner for abandoned projects. | open | WP-010 |
| Q5 | Public contributions: rate limiting/abuse handling for logged-in contributors on public projects. | open | WP-020 |
| Q6 | Legal pages: imprint and privacy notice (ORCID login, stored email). | open | before public launch |
| Q7 | Signup requires `email*` but the ORCID `/authenticate` scope may not return an email. Check the real sandbox login. | verify | WP-001 |
| Q8 | RJSF with shadcn theme vs own renderer for nested forms. | spike | WP-033 |
| Q9 | Can LinkML derive JSON Schema and SHACL from the profile, or do we write generators? | spike | WP-032 |
| Q10 | Getty SPARQL adapter: latency, rate limits, mapping of Getty's SKOS-XL/GVP model to `ConceptRef`, lazy tree loading, branch search. | spike | WP-041 |
| Q11 | Where do the KuR columns (Verpflichtungsgrad, Wiederholbar, Vokabularempfehlung, `tree`, `type`, `unit`) live? Decided: in the profile, not in the ontology (ADR-0008). | decided | WP-032 |
| Q12 | Model tier per work package (see `roadmap.md`): which GWDG/DeepSeek/Claude model is actually used for planning, execution and review. | open | before agent runs |
| Q13 | Who may register vocabulary sources? MVP: admins only. Revisit if project owners need their own SPARQL/JSKOS endpoints. | open | WP-038 |
| Q14 | Which licenses count as open (definitions may be copied, no publish confirmation needed)? Can adapters read license info reliably (Getty ODC-By, DANTE per vocabulary)? Attribution text format in exports (ADR-0009). | open | WP-042 |
| Q15 | Which DCAT profile (DCAT-AP, NFDI4Objects convention) must the dataset description follow for harvesting? | open | WP-054 |
