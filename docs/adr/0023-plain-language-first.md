# ADR-0023: Plain language first, semantics on demand

Status: accepted (2026-11-10; A1–A5 as recommended, human). Amended 2026-11-26 (human, Q178): a person's ORCID iD is shown on every
screen as the ORCID icon beside the name, linked to the ORCID record, the full iD on hover (ORCID display guideline); not a technical detail.

## Context
conserFAIRy serves two groups. Most users are conservators and restorers: they document objects and treatments, and some of them adapt a
form (profile) for their institution. A smaller group works with the semantic web: they build vocabularies and ontologies and check
the exports. The app was built bottom-up along the data chain (vocabulary → ontology → profile → record), so its screens show what the
data model contains: URIs, namespaces, SKOS/OWL/SHACL names, CRM classes and properties, "releases", "pins", slugs and import modes.
The first group then needs knowledge they should not need. The form designer (WP-022) applied the opposite rule and works: the form in
plain words, technical details in a closed panel.

## Decision
1. **Three audience tiers per screen** (A1). Each screen belongs to one tier and follows its rules:
   - **Tier 1 — documenting and adapting forms** (project list and overview of documentation and profile projects, records, record form,
     pin dialog, completeness check, downloads, form designer, setup and import dialogs in their default path): plain language only.
     No IRIs/URIs, CURIEs, namespaces, CRM/SKOS/OWL/SHACL/RDF terms or slugs as visible text in the default view.
   - **Tier 2 — vocabularies** (concept table, tree, concept detail, concept scheme): vocabulary words ("term", "broader term",
     "preferred term"); the web address of a term is secondary information (copy button, technical panel).
   - **Tier 3 — ontologies and expert views** (classes, properties, import reports in detail, technical panels): technical terms are
     allowed, each with a one-line plain explanation where it is first shown.
2. **Semantics on demand.** Technical information is never removed; it moves into a closed "Technical details" panel (one shared
   component), a tooltip or the downloads. Exports keep their standard formats and names (Turtle, JSON-LD) inside the download menu.
3. **One glossary** (`docs/design/ui-glossary.md`, de + en) maps every model term to its UI word per tier (A2). UI strings follow it;
   new strings are checked against it in reviews. Domain model, API and code keep the technical names.
4. **Messages say what to do.** Errors, hints and empty states name the next step in plain language, not the rule that failed.
5. **One main action per page.** Each page has a short title, one sentence of purpose where it helps, and at most one primary button;
   everything else is secondary (outline/ghost, menus).
6. **Checked by tests.** Tier-1 screens get a test that their default view contains no `http`, CURIE (`xx:Name`) or CRM code
   (`E22`, `P70`) text, as the form designer test does (WP-022).

## Options considered
- *Global "expert mode" switch* (A5): one user setting that shows all technical details everywhere. Rejected for the MVP: it doubles every
  screen state and hides the information from those who need it only now and then; per-panel disclosure is enough. Can be added later.
- *Separate expert app or routes*: rejected; the same data, two UIs to maintain.
- *Leave as is, polish later*: rejected; every new screen would copy the current technical style.

## Consequences
- WP-071 applies the rules to the existing pages before the MVP demo (WP-026); later packages follow them from the start.
- `docs/review-checklist.md` gets one item: "UI text follows ADR-0023 and the glossary; tier-1 screens have the no-IRI test".
- AGENTS.md frontend conventions get one line pointing here.
- Import of vocabularies/ontologies keeps the ADR-0020 questions, but the default path asks them in plain words with recommended answers
  preselected; namespace choices move under "Advanced" (A4).

## Decisions needed (recommendations first)
- **A1 Tiers** as above, with setup/import dialogs in tier 1 (default path) and their detail in tier 3. *Recommended.*
- **A2 Glossary core terms** (en / de), proposed:
  release → *published version* / *veröffentlichte Version*; pin a profile release → *choose the form version* / *Formularversion wählen*;
  profile → *form profile* / *Formularprofil*; ontology → *data model (ontology)* / *Datenmodell (Ontologie)* in tier 1;
  slug → *short name (part of the web address)* / *Kurzname*; URI → *web address* / *Webadresse*; frozen → *fixed, read-only* / *festgeschrieben*;
  SHACL report → *completeness check* / *Vollständigkeitsprüfung*; RDF download → *download as linked data* / *als Linked Data herunterladen*;
  concept → *term* / *Begriff*; binding → *vocabulary of a field* / *Vokabular des Feldes*. *Recommended* — you may know better words used in the field.
- **A3 Project web address and namespace** leave the project header and the overview's main list and go into the overview's technical
  panel (still copyable). *Recommended.*
- **A4 Import default path:** recommended answers preselected (vocabulary/ontology: "keep as imported, read-only"; namespace: conserFAIRy),
  questions worded as "Do you want to change it here?"; namespace under "Advanced". *Recommended.*
- **A5 Expert mode switch:** not in the MVP (see Options). *Recommended.*
