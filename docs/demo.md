# Demo script

About 25 minutes: the finished example first, then documenting live, then a short look behind the scenes for experts.
Preparation: install and run `make demo` (see `docs/install.md`), sign in once with your ORCID sandbox account, then make yourself
an admin of the demo organisation: `docker compose exec backend python manage.py create_organisation --segment werkstatt --admin <your
ORCID iD>` (without Docker: `uv run python manage.py …` in `backend/`). UI labels are given in English with the German label in
brackets; switch the language in the user menu at the bottom of the sidebar (*Language / Sprache*).

The example data is invented: every person, number and site in `kur-example` is fictional, and so is the organisation it belongs to,
*Conservation workshop Exampletown (invented)* (*Restaurierungswerkstatt Beispielstadt (erfunden)*).

## Part 1 — A finished documentation (8 min)
| # | Do | Expected result | Say |
|---|---|---|---|
| 1 | Sidebar → *Documentation* (*Dokumentation*) → **Example: disc brooch and necklace from grave 112** | The project opens on its records: two objects and the records about them (documentation records, condition assessments, examinations, persons, …) | conserFAIRy documents conservation work with a shared form; this is one case. |
| 2 | Open the object **Disc brooch with garnet inlays** (EX-2026-0112) | The object page with its sections on the left (*production*, *receipt*, *previous environmental conditions*, *conservation conditions*, …); *Show fields* (*Felder zeigen*) has the required fields ticked | The form comes from the KuR standard form; nobody had to program it. Everything turns around the object. |
| 3 | Tick *Recommended* and *Optional*; open the lists below the object: *documentation record* (EX-2026-0112-D1), *condition assessment* (two: before and after the intervention), *examination*, *sampling* (open it, then its *sample* and the sample's *examination*), *conservation concept*, *intervention* (with its three treatments and the concept it follows), *risk assessment*, *monitoring* | Each is a record of its own page, linked to the object: X-radiography, XRF, a fibre sample identified under the microscope, cleaning, corrosion inhibition, consolidation with Paraloid B72 | This is the object biography: from the soil block to the showcase. |
| 4 | Look at a term, e.g. *bronze disease* in a condition assessment under *condition description → damage* | Below the term: its place in the LEIZA conservation thesaurus | Terms come from a shared vocabulary, so the data can be compared and found. |
| 5 | Scroll down → *Check this record* (*Diesen Datensatz prüfen*) | "Everything the form asks for is filled in." | The completeness check uses the form's rules; it never blocks saving. |
| 6 | *All records* → *Check all records* (*Alle Datensätze prüfen*) | The necklace (EX-2026-0113) and its records list what is missing or should be checked, by field name | Records may be incomplete; the check shows what to add. |
| 7 | Back in the brooch: ⋯ → *as linked data (Turtle)* | A `.ttl` file downloads (CIDOC CRM) | The same data, ready for research data infrastructures (FAIR). |

## Part 2 — Documenting live (10 min)
| # | Do | Expected result | Say |
|---|---|---|---|
| 8 | *All projects* → **New project** (*Neues Projekt*) | "What do you want to do?" with *Document* selected | |
| 9 | Title "Demo: bronze pin"; keep the form **KuR standard profile (recommended)**, version 0.4; *Belongs to* (*Gehört zu*) → **Conservation workshop Exampletown (invented)** → **Create and start documenting** (*Anlegen und dokumentieren*) | The empty records list with **New record**; the header names the workshop | One step: the project is ready to document, and it belongs to the workshop, not to one person. |
| 10 | **New record** (*Neuer Datensatz*): the object page opens; *object title* "Bronze pin", *identification number* "DEMO-0001" → **Save** (*Speichern*) | Fields show "Required" until filled; the saved object shows its empty lists | The object is the starting point; everything else is recorded from it. |
| 11 | On the object: *documentation record* → *+ add* → *record identifier* "DEMO-1" → **Save**; back on the object: *condition assessment* → *+ add* (opens the condition assessment page, linked to the object) → *damage* → *Add* → *Choose a term…* (*Begriff wählen…*) → search "bronze" → **bronze disease** | Both are linked to the object; the term shows its path in the thesaurus | Search, browse the tree, or type your own wording if no term fits. |
| 12 | **Save** (*Speichern*) | The condition assessment with hints ("… need attention", "… notes") | Saving always works; hints say what is still missing. |
| 13 | Tab *Versions* (*Versionen*) → **Publish version** "1.0" | Version 1.0 in the list with a *Download* menu | A published version is fixed and can be cited. |

## Part 3 — Behind the scenes, for experts (5 min, optional)
| # | Do | Expected result | Say |
|---|---|---|---|
| 14 | *Forms* → **KuR standard profile** → *Make my own copy* (*Eigene Kopie anlegen*) → tab *Form* (*Formular*) | The form designer: sections and fields in plain words; per field *How important is this field?* | Institutions adapt the form without touching the data model. |
| 15 | Open a field → *Technical details* (*Technische Details*) | The CIDOC CRM path behind the field | The semantics are there, just not in the way of documenting. |
| 16 | *Vocabularies* → **LEIZA Conservation Thesaurus** → *Terms* (*Begriffe*) → *Tree* | 1024 terms, table or tree | |
| 17 | *Data models* → **Conservation and Restoration Ontology (kur)** → *Classes* | The classes of the KuR data model, each line explained | |

## Reset after the demo
Delete the projects you created live (⋯ → *Delete project…*; published projects cannot be deleted) or start from scratch with
`make db-reset && make demo` (all local data is lost).
