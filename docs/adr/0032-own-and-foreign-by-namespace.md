# ADR-0032: Own and foreign follow the namespace; the mode only records how a project started

Status: accepted (2026-11-24, human: "do it", at the Prepare of batch "Graph overhaul"). Amends ADR-0020 (modes after creation,
foreign elements in ontologies) and the "only reusing ontologies build on others" consequence of ADR-0014/ADR-0025 B3; closes Q150.

## Context
`Project.origin` (`new` | `frozen` | `continued` | `reused`, ADR-0020) is fixed at creation. After creation the code reads it in three
ways only: `frozen` makes the project read-only; `reused` plus a full-URI `local_id` marks a foreign (read-only, removable) element;
and only `reused` ontologies may build on releases of others (`add_import` refuses the rest with `reuse.not_reusing`). So a data
model started empty can never take a CIDOC CRM superclass later (Q150), and `new` and `continued` behave alike after creation. FrankenVoc
(WP-065) and FrankenOnt (WP-180) need one rule for "copy or link" that does not depend on how the project was started.

## Decision
1. **Read-only or editable** is the only project-level distinction after creation: `frozen` projects are read-only (unchanged).
2. **Own and foreign follow the namespace.** An entry is *own* when its URI lies in the project's namespace (minted notations, and
   kept original URIs inside it: `continued`); every other entry is *foreign*: read-only, can only be included or removed, changed
   through own subclasses or subproperties (ADR-0014). No check reads `origin == reused` for this any more.
3. **Every editable ontology may build on releases of others** (`Project.imports`, still one release per project, ADR-0025 B3) and
   take elements from them, whatever its origin.
4. **The mode is the import choice** (keep as a read-only snapshot / continue my own work in its namespace / start a new work in a new
   namespace) plus `new` for empty projects. Its effects happen at creation (base release, namespace, new URIs for reused concepts);
   afterwards `origin` only records how the project started (provenance, exports, the import report).
5. **Copy or link, one rule per kind:**
   - **Data model elements are always linked:** they keep their URI and stay foreign. "Copy and change" is an own class or property
     *based on* the original (subclass/subproperty, WP-159), never a second definition of the same URI (ADR-0025 B1).
   - **Vocabulary terms are linked or copied.** Link: use the original term as it is (bindings and sources, ADR-0008; no copy).
     Copy: an own term with a new URI in the project's namespace and `skos:exactMatch` to the original (ADR-0020, unchanged); copy
     only to change or own it. Keeping an original URI *and* editing it happens only in its own namespace (`continued`).
6. **Classes a form can document** are the classes of the data model release: own ones and foreign ones it has taken in. Any foreign
   class (CRM or another model) becomes a form page by taking it into the data model; nothing is specific to CIDOC CRM.

## Why
Two questions remain that matter after creation (may I edit this project, is this entry mine), and both have one checkable answer.
The namespace already says what a project defines (ADR-0025 B1); reading it instead of the mode removes the `reused` special cases and
the gate behind Q150. Linking ontology elements and re-minting copied concepts is common Linked Data and SKOS practice.

## Options considered
- **Keep the four modes as behaviour (status quo):** Q150 needs another special case; FrankenOnt and FrankenVoc would need rules per mode.
- **Let any ontology add imports, keep `reused` for foreignness (Q150 b alone):** a `new` ontology taking a CRM class would then
  treat it as own and editable under CRM's URI, which ADR-0025 B1 forbids.

## Consequences
- Code: the foreign check (`ResourceService`, `ResourceGuards`, frontend `isForeign`; the CRM checks were removed by WP-208) reads the namespace; the
  `reuse.not_reusing` refusal goes (WP-206). Domain model: `Project.origin` described as provenance.
- A `continued` file that contains entries outside its namespace (e.g. copies of `foaf:Person`) shows them as foreign and read-only.
- The stale-match problem of copied terms (an `exactMatch` that stops being true after the meaning changes) is a hint in the
  vocabulary report with a one-click "close match", never automatic (WP-207, with FrankenVoc).
