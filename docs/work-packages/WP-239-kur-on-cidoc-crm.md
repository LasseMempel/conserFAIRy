# WP-239: KuR data model on plain CIDOC CRM, own classes only where KuR sees differently

Status: draft   <!-- outline from the Prepare of the forms batch (human 2026-11-30); tasks and size are written at its own Prepare -->

Tier: strong   ·   Depends on: WP-227   ·   Size: to be split at its Prepare (generator, then example data)

## Goal
The KuR seed uses CIDOC CRM classes (and CRMsci) directly wherever the KuR class says the same as the CRM class, and keeps an own
KuR class only where the conservation view differs from CRM or where the app needs two classes for two roles. The object biography
stays a chain of CRM events with time spans, so the data can join federated CRM knowledge graphs; the form gets fewer, clearer
classes. Seed change (Q109): `kur-mapping.csv`, `kur-relations.csv`, `build.py`, the KuR example.

## Reasoning (human and agent, 2026-11-30)
**Events stay events.** An object biography is a sequence of CRM events (production E12, acquisition E8, interventions E11, sampling
S2, examination S27 …), each with `P4 has time-span`. Turning an event into a plain date on the object (first idea: "Eingang" as a
receipt date) loses the event: a federated graph can no longer find "acquisitions in 1980" or the actor of an acquisition. So the
earlier idea "classes with one or two values become plain fields" is dropped for events. It still fits values that are not events
(a number of hours of work could be a plain number on the measure, E54 is CRM's way and optional here).

**Fewer classes by using CRM directly, not by flattening.** Most KuR classes are subclasses of one CRM class and add nothing but a name
(`kur:Herstellung` ⊑ `crm:E12_Production`, `kur:Eingang` ⊑ `crm:E8_Acquisition`, `kur:Person` ⊑ `crm:E21_Person`,
`kur:Einrichtung` ⊑ `crm:E74_Group`, `kur:Kennzeichnungsnummer` ⊑ `crm:E42_Identifier`, `kur:Masse`/`Hoehe`/… ⊑
`crm:E54_Dimension`, `kur:Zustand` ⊑ `crm:E3_Condition_State`, `kur:Messung` ⊑ `crm:E16_Measurement`). Using the CRM class itself
removes the class and its subclass statement, and other CRM data matches without reasoning.

**When an own class is needed** (any one is enough):
1. *Different point of view*: the KuR concept is narrower in a way that matters to conservation and is not a CRM type: Erhaltungsmaßnahme
   vs. Eingriff (a measure groups interventions; both are E11), Gefährdungsbewertung, Erhaltungskonzept, Monitoring vs. Untersuchung
   (both S27/E7), Dokumentation (E31 with KuR's record metadata).
2. *Two roles of one CRM class in one form*: the app has one page per class (ADR-0028 § 3, ADR-0031 § 3), so the object and the
   examination device (both E22) cannot both be `crm:E22` pages; one of them needs an own class (or the device becomes a term).
3. *Two parts of one CRM class side by side*: fields are told apart by property and class (`ProfileTree` steps), so five fixed
   dimensions under `P43 has dimension → E54` are one field, not five. Either one repeatable "dimension" part with a type term
   (weight, height, width, depth, diameter: the CRM way, `P2 has type`), or own subclasses as today (the form shows five labelled fields).
Otherwise a type term (`P2 has type` → a KuR vocabulary term) says the rest, as CRM intends.

**Properties** follow the same test. WP-182 (human 2026-11-18) gave every KuR relation an own subproperty so the data model view is
connected (CRM properties have broad domains and ranges). Where the CRM property already connects the two classes used (e.g.
`P108i was produced by` between E22 and E12), the own property adds only a name; where it does not, it stays. This revisits a
human decision of WP-182 and is decided at the Prepare.

## Decisions (open, for the Prepare of this package)
- D1 Which KuR classes become plain CRM classes (list above as the proposal; check that the designer offers pages and parts for
  classes of a built-on model).
- D2 Dimensions: one repeatable typed dimension (fewer classes, the person picks the kind) or five subclasses (guided form, five
  classes).
- D3 Examination device: own class, or a term of a device vocabulary (Q118) instead of a page.
- D4 KuR relation properties: keep all (WP-182) or only where the CRM property does not connect the classes.
- D5 Record metadata (Datensatzerstellung E65, Datensatzänderung E7 on the Dokumentation): keep as CRM events, or plain
  `dcterms:created`/`modified`/`hasVersion` fields (these describe the record, not the object's biography).
- D6 Whether the rule "own class only for a different view or a second role" becomes an ADR for every seed and example.

## Human steps
None.

## Result
