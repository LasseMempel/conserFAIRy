# ADR-0031: One life cycle for every address

Status: accepted (2026-11-20, human; discussion 2026-11-19/20 at the Prepare of batch "Addresses and organisations"). Amends ADR-0028
§ 2–3 (record addresses `<word>/<id>` from an identifier field), ADR-0030 § 2–3 (CSV columns by word, identity by identifier) and
ADR-0002 (slug changeable until the first release); extends ADR-0004 (deprecation).

## Context
Concepts, classes and properties get a notation that is fixed once saved; afterwards they are deleted (while no release contains them)
or deprecated with an optional `replaced_by`. Records grew their own life cycle: a class form had a `word` and an `identifier_field`;
the address `<word>/<id>` followed the identifier until a release, then a separate `replace` endpoint and an address dialog corrected
it, and links of other projects were detached on every move. Project slugs could change until the first release, moving every URI of
the project. Each special case needed its own code, UI and tests (`RecordAddress`, `RecordMoves`, `replace`, word rules,
`keepIdentifier`/`normaliseId`), and cross-project links to records (WP-166) would have needed more. On the web the one stating a link
is responsible for it; a URI that is no longer wanted is deprecated, not moved.

## Decision
1. **Every resource is minted the same way.** Its `local_id` is a notation (ADR-0002: 6 characters, server-generated, editable in the
   create form), records included; kept original URIs of imports stay as they are (ADR-0020). Records' URIs are
   `namespace + notation` like every other resource; no class, word or identifier value is part of an address.
2. **An address is fixed when its thing is first saved**, whatever the kind: resources, projects (slug fixed at creation; an own
   namespace only while nothing is minted in it, as today), organisations (segment). Rows of a staging import are not created until
   the commit (ADR-0002).
3. **Class forms have no `word` and no `identifier_field`.** A class form is named by its class (one class form per class, ADR-0028
   § 3); identifier properties are ordinary fields the user models, with no uniqueness or other meaning in the app. A record without
   a name is shown by its class label and notation.
4. **The end of a thing is the same for every kind:** delete while no release contains it; otherwise (or by choice) deprecate, with an
   optional `replaced_by` (internal `{ref}` or `{uri}`, ADR-0004), records included. A wrong address is corrected by creating the right
   thing and deprecating the wrong one with `replaced_by`; there is no rename and no separate replace action.
5. **A replacement inherits the project's own links:** deprecating with an internal `replaced_by` rewrites every resource of the same
   project that points to the old thing to point to the replacement (records: linked lists, picks; vocabularies: narrower and related
   terms; data models: subclasses, domain/range), in the same transaction. Links from other projects are never rewritten; they reach
   the replacement through `replaced_by`, or stay as they are when the target is deleted (their author is responsible).
6. **The history is the releases** (ADR-0004): a moved link is not kept as a deprecated link; the released snapshot keeps the old
   state. Unreleased states have no history (undo is Q44).

## Options considered
- *Keep per-kind rules* (records follow the identifier, slugs until the release, "fixed once another project links to it"): each new
  kind or seam adds a rule; rejected.
- *Records keep `<word>/<id>` but fixed at creation*: readable addresses, but it keeps the word, the identifier field and an implicit
  uniqueness of identifier values that the ontology does not state; rejected.
- *No link inheritance* (deprecate only marks): replacing an object leaves its interventions on the deprecated record, where linked
  lists no longer show them (Q129); rejected.
- *Deprecate moved links instead of rewriting them*: links are not resources (they are derived from the data of the linking resource);
  releases already keep the old state; rejected.

## Consequences
- WP-186 (records minted like resources; word, identifier field and record `replace` removed), WP-189 (deprecate with link inheritance
  for every kind; slug fixed at creation) and WP-188 (UI) replace WP-141/163's address life cycle and the planned WP-166 and WP-169.
- Deprecating a term with a replacement moves its narrower terms under the replacement (a behaviour change for vocabularies).
- CSV import (ADR-0030) needs a new way to say which rows are one record: Q139, decided at the Prepare of WP-041/WP-138.
- The KuR form (`fixtures/build/`) and the example project lose words and identifier fields (seed change, Q109).
