# ADR-0021: Free text in concept fields

Status: accepted (2026-11-09, human decision Q32); amends ADR-0008 § Value shape

## Context
ADR-0008 stores every concept value as a URI plus a label snapshot. Real documentation work often has no matching concept: the vocabulary
lacks the term, the user does not know the URI, or the term is still being discussed. Forcing a URI produces fake or wrong URIs; refusing the
value loses information.

## Decision
- A concept field accepts three kinds of value, in this order of preference:
  1. a concept picked through the binding: `{"uri", "label"}`;
  2. a manually entered URI: `{"uri", "label"?, "unverified": true}`;
  3. free text: `{"text": "…", "lang": "de"}` (`lang` optional).
- Free text and values outside the effective binding are **conformance issues** (`warning`), never structure errors (ADR-0017). SHACL reports
  them on export; nothing blocks saving, release or export.
- The profile does not switch free text off in the MVP (no per-field option).
- RDF export of free text: a typed blank node of the field's range class, e.g. `crm:P2_has_type [ a crm:E55_Type ; rdfs:label "Korrosion"@de ]`
  (valid CRM, same pattern as names; SHACL still reports it against `sh:nodeKind sh:IRI`). No dummy URIs are ever minted.

## Why
Accepting dirty real-world data and flagging it keeps records complete and honest; a dummy URI would claim an identity that does not exist.

## Consequences
- Domain model § Resource data format: the free-text variant of a concept value.
- WP-017: the structure schema allows the three variants; the conformance check warns on free text (`concept.free_text`) and on values outside
  the binding (`binding.outside`, `BindingChecker`). WP-024: the picker offers "use as text" when nothing matches. WP-025: export as typed blank node.
