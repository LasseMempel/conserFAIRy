# ADR-0026: Organisations own institutional namespaces; site admins verify them

Status: proposed (2026-11-12). Discussed with the human 2026-11-12; open points C5–C11 below. Extends ADR-0002 (URI pattern) and
ADR-0005 (roles); builds on ADR-0025 (one defining project per platform URI).

## Context
Namespaces are usually defined by institutions, and their people fill them with projects: `…/conserfairy/leiza/conservationthesaurus`
rather than `…/conserfairy/conservationthesaurus`. Today every project lives at `BASE_URI + slug + "/"` and belongs to its members
only. Login is ORCID only: it proves who someone is, not where they work, so anyone could claim an institution's namespace if the app
let users create organisations themselves. Federated academic login (DFN-AAI / eduGAIN, the NFDI AAI) would prove affiliation, but
needs a federation registration and SAML/OIDC; it should be possible later without rebuilding the permission model.

## Decision
**Answered (human, 2026-11-12):** C1–C4, the identifier list of C1 (proposed by the human), no moving of existing projects (C4).

- **C1 Organisation.** An organisation has a URI segment (`leiza`), a name, and an optional list of identifier IRIs (ROR, Wikidata, or
  any other http(s) IRI; no source type is stored, a lookup recognises ROR and Wikidata by the IRI). Each identifier belongs to at most
  one organisation. Every organisation gets its own platform URI `BASE_URI + segment + "/"`, also when it has no external identifier;
  the external ones are exported as `owl:sameAs`.
- **C2 Verified by a site admin.** Only a site admin creates an organisation, after checking it outside the app, and names its first
  organisation admin. Organisation admins add and remove members by ORCID iD, like project members today.
- **C3 Memberships carry their source.** `OrganisationMembership.source` is `manual` now; a later federated login adds `federation`
  memberships from the institution's claims (home organisation, entitlements) and refreshes them at each login. Permissions read
  memberships only, never the login method, so adding the federation changes no permission check. ORCID stays the account; a federated
  login would be a second login of the same account.
- **C4 Projects in an organisation.** A project belongs to an organisation from its creation or never (no moving: URIs would change).
  Its namespace is `BASE_URI + segment + "/" + slug + "/"`. Slugs stay globally unique, so app routes (`/p/:slug`) do not change.
  A released personal project reaches an organisation only by reuse (new project URI; vocabularies re-mint, ontologies reference,
  ADR-0025); the personal project can then be deprecated in favour of the new one. Personal projects keep `BASE_URI + slug + "/"`.

## Open (decide before the packages become ready)
- **C5 Rights from the organisation.** Recommended: organisation admins are owners of every project of their organisation (an
  institution must not lose access when an employee leaves); plain members get no project rights from the organisation; project roles
  decide everything else. Alternative: no implicit rights at all.
- **C6 Who may create projects in an organisation.** Recommended: any member. Alternative: organisation admins only.
- **C7 How site admins create organisations.** Recommended: a management command (`manage.py create_organisation`) for the first
  organisations; an in-app site-admin page later. (`/admin/` is going to be non-public, WP-081.)
- **C8 Segment rules.** Recommended: the slug pattern; segments and project slugs are reserved against each other (no project `leiza`
  next to the organisation `leiza`); a segment is fixed once a project of the organisation has a release.
- **C9 Visibility.** Recommended: the list of organisations (name, identifiers, public projects) is public; organisation membership does
  not make private projects visible (C5 covers admins).
- **C10 Leaving.** Recommended: removing a member ends their organisation role only; their project roles stay until a project owner
  removes them (as today). The last organisation admin cannot leave (as the last project owner, WP-010).
- **C11 Organisations as values in records** (e.g. "carried out by"): recommended later, as a vocabulary source of registered
  organisations plus remote ROR/Wikidata lookups (outbound requests, review tier); not part of the first packages.

## Why / options
- *Self-service organisations:* anyone could claim `leiza`; no proof of affiliation with ORCID alone.
- *ORCID employment entries as proof:* mostly self-asserted; institution-validated entries are rare. Usable as a hint at most.
- *Email domain check:* cheap, but weak (shared or former addresses) and still self-service.
- *Federated login now:* the robust answer, but a federation registration, SAML/OIDC and claim mapping before any institution can
  start. C3 keeps the door open.
- *Organisation as a namespace only (no members):* nobody could act for the institution once its people change.

## Consequences
- Domain model (on approval): `Organisation` (segment, name lang map, identifiers list of IRIs, verified_by, verified_at, created_at);
  `OrganisationMembership` (organisation, user, role `admin`|`member`, source `manual`|`federation`); `Project.organisation` (FK,
  nullable, set at creation, fixed). `core/permissions.py` gets the organisation checks.
- `UriBuilder` and the resolver (WP-038) know the organisation segment; the w3id rule needs no change (it forwards everything under
  `conserfairy/`).
- Work packages (drafts): WP-101 organisations and memberships; WP-102 projects in organisations. Outline rows: WP-103 organisations as
  values (C11), WP-104 federated login (C3).
