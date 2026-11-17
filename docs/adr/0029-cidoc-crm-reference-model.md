# ADR-0029: CIDOC CRM as reference model

Status: accepted (2026-11-15, human; discussion 2026-11-14/15). Amends ADR-0014 ("the app is domain-agnostic"). Amended 2026-11-17: § 7 (term property check).

## Context
CIDOC CRM is the reference model of the domain. Application ontologies such as KuR are meant to point to it through superclasses and
superproperties, so their data is interoperable. Inside the app CRM was missing: KuR's superclasses were bare addresses, and 125 of the
166 field paths of the KuR form use CRM properties that no ontology project of the app contains, so such a form could not be built in
the designer. The ontology model had one class for "applies to" and one for "value" per property, and inverse properties were ignored.

## Decision
1. **Shipped:** CIDOC CRM 7.1.3 and CRMsci 3.2, CRMinf 1.2.1, CRMdig 5.0, CRMarchaeo 2.1.1, CRMtex 2.0 (official FORTH RDFS,
   CC BY 4.0) and CPM (aligned ontology) as public frozen ontology projects (`fixtures/seeds/cidoc/`, WP-120); newer editions arrive
   through the edition import (WP-098); the newest stable edition is the default, no harvester (human, 2026-11-15). Seed files stay unchanged; the importer gains fallbacks that help every upload: title from
   `rdfs:label`, else the ontology's short name; version from the last segment of `owl:versionIRI` when `owl:versionInfo` is prose;
   an overlong comment is cut at a paragraph end (about 2,000 characters) and the element shows its canonical address and version IRI.
   Missing metadata is normal (human, 2026-11-15): a value the workflow does not need stays empty and is not shown; files are imported
   as they are (CPM without licence and version, its two placeholder elements included).
2. **The app still works without CRM.** CRM-aware features switch on when an ontology builds on CRM (`Project.imports`).
3. **Inheritance is a suggestion, never a copy.** Properties of superclasses are worked out when needed: the form designer lists a
   class's own properties first; CRM properties come behind "More from CIDOC CRM"; "make our own based on this" creates an application
   property as a subproperty in the ontology. Forms may use CRM properties directly or own subproperties; a hint prefers own ones.
4. **Term classes:** a class whose entries are vocabulary terms is a subclass (transitively, across built-on ontologies) of
   `crm:E55_Type` or `skos:Concept` (site setting; default these two). The ontology editor sets it with one checkbox ("Its entries are
   terms from a vocabulary"): `E55_Type` when the ontology builds on CRM, else `skos:Concept`. A property whose value is a term class
   is a term field; which vocabulary or branch stays in the form (ADR-0008), with a default per term class for the whole form.
5. **Several classes per property:** "applies to" and "value" are lists with union meaning, exported as `owl:unionOf`; the importer
   reads `owl:unionOf` in domain and range. The graph draws an edge per pair; connecting two classes with an existing property adds to
   its lists.
6. **Inverse properties:** a property may name its inverse (`owl:inverseOf`, imported; CRM states 286 pairs). Links are stored once;
   the other direction is read from the same row (ADR-0028). The export can add the inverse statements and the CRM superclasses and
   superproperties ("with inferred statements") for users without a reasoner. Full reasoning (OWL RL, or the Oxigraph read model of
   ADR-0001) is for later analysis, not for data entry.
7. **Checks warn, never block:** in an ontology that builds on CRM, a class without a CRM superclass, a property without a CRM
   superproperty, a term property not under a CRM property whose value is a term class (`P2_has_type`, `P45_consists_of`,
   `P32_used_general_technique` …; amended 2026-11-17, human: `P45` → `E57_Material` is correct modelling but not under `P2`).
   Imported foreign ontologies only get these in their report.
8. **CRM patterns are the model** for names and identifiers in the record export (`P1_is_identified_by` → `E41`/`E42` →
   `P190_has_symbolic_content`, as today) and for the ready-made building blocks: measurement (`P40` → `E54` → `P90`/`P91`, Q103) and
   time span (`P4` → `E52` → `P82`, Q104).

## Options considered
- *Copy inherited properties into each class*: rejected; bloats every ontology and form.
- *Only own subproperties in forms*: rejected; direct use of CRM properties is the most interoperable choice.
- *Enforce CRM superclasses*: rejected; foreign ontologies cannot be changed and small projects start without CRM.

## Consequences
- Domain model: `OwlProperty.domain`/`range` become lists; `OwlProperty.inverseOf` (reference). No new field for term classes
  (`subClassOf`).
- `PropertyCandidates` reads the built-on releases, not only the form's own ontology release.
- Q93 answered (files and versions); Q102 follow-ups (WP-131), Q103, Q104 build on § 8; Q105 decided by § 5; Q107 by § 4.
- WP-120 moves before the form work; WP-124 gets the term-class checkbox and the lists.
