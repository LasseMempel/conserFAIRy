# Audit 2026-11 · Task 3: new-user walkthrough

Persona: Clara, conservator, knows her objects and no SKOS/OWL/SHACL. Driven with Playwright (Chromium, 1280×800,
`deviceScaleFactor` 1) against the demo data, German first, English spot checks, light and dark mode, one 390 px pass.
Setup: `make demo` (dev database: already loaded, nothing changed) and, so the walkthrough leaves no projects behind, the same
`seed_demo` in the throw-away database `conserfairy_e2e` with servers on 8001/5174 and a session from `manage.py e2e_session`.
Screenshots are in `screenshots/`. Three journeys: document a record, change the form, import a file.

**Overall:** documenting works without any semantic-web word, and the term picker, hints, leave dialog and completeness check are
understandable. Clara gets stuck in the two expert journeys (changing a form, importing) and nobody tells her what the app is or
what to do first.

## Findings

### High (a new user gets stuck or is misled)

| # | Where | What happens | Expected | Fix |
|---|---|---|---|---|
| W-1 | Form designer (`15-designer-de.png`), `components/profile-editor/` | "Design a form change" = "we need one more field". There is no way to **add** a field or section: fields can be renamed, reordered, removed, nothing else. No text says so. | Either an "Add field" action or a sentence that new fields come with a new version of the data model and whom to ask. | Decide (open question); until then an explanation line in the designer. |
| W-2 | Designer → documentation project | After saving the form nothing says how it reaches her records. The path is: *Versions* → publish → own documentation project → *Overview* → "Formularversion wechseln". Each step is on another page; a published form that no project uses looks finished. | After "Gespeichert": "To use this form: publish a version, then choose it in your documentation project" with links. | Next-step hint in the designer and in the publish confirmation. |
| W-3 | Import dialogs (`23-import-csv-de.png`, `24-import-report-de.png`) | Server messages appear verbatim: English in the German UI and technical: `Unsupported file type. Use one of: .json, .jsonld, .owl, .rdf, .ttl, .xml.`; `Import rejected. https://example.org/hausliste/c prefLabel: more than one value in language 'de'`; license "unknown". ADR-0023 (tier 1, no IRIs or semantic terms) and the i18n rule are both broken here. | A German/English sentence per error class ("Der Begriff „Riss“ hat zwei Hauptbezeichnungen auf Deutsch"), raw message under "Technical details". | Error codes from the importers (`ServiceError.extra`), mapped in i18n; `ProblemAlert` shows the raw text only in the technical panel. |
| W-4 | Import, all three dialogs | "Die erhaltene Datei (.ttl, .jsonld oder .rdf)". A conservator has a spreadsheet of terms. A CSV is offered by the file chooser (no `accept`), then rejected with W-3. No word on where such a file comes from or what to do with a list. | Say who produces these files; link "I have a list of terms" to the future CSV import (WP-041) or to creating a vocabulary. | Help text + `accept` attribute; row for the roadmap. |
| W-5 | "Eigene Kopie anlegen" (`14b-copy-dialog-blocked-de.png`), `components/project/make-copy-dialog.tsx:44-61` | Three hurdles in one small dialog: the only version is not preselected; "Kurzname" is mandatory, unexplained, and typing "Unser Hausformular" disables the button without any message; the title field is "Titel (Englisch)" only, so a German title is stored as English and then shown italic and pale everywhere as a fallback (W-12). The create-project dialog solves all three (title first, short name derived under "Erweitert"). | Same pattern as "Neues Projekt". | Reuse the title/short-name fields of `create-project-dialog.tsx`; preselect the newest version. |
| W-6 | Record form vs. designer, `components/record-form/visibility.ts:33-35` vs `lib/profile-draft.ts:78-84` | The same form is cut into different chapters: the record form puts "Zustandserfassung" under **"aktuelle Maße"** and "Objektkennzeichnung" under "Objektbeschreibung" (group of the first nested field that has one); the designer puts both under "Weitere Felder". "Condition assessment" under "current dimensions" is simply wrong for a conservator. | One rule in both places; a section without a group goes to "Weitere Felder" (or the KuR form assigns groups to its sections). | Use the designer's rule in the form; tell the KuR form authors that at least nine top-level sections have no group (seed file, not edited here). |

### Medium (confusing, costs time)

| # | Where | What happens | Fix |
|---|---|---|---|
| W-7 | Home (`01-home-anonymous-de.png`, `02-home-de.png`) | No sentence about what conserFAIRy is or what to do first; a table with "Vokabular · festgeschrieben · für alle sichtbar · veröffentlicht". The avatar placeholder reads "OR" next to "Anmelden mit ORCID". | Welcome area with three starting points (see ideas). |
| W-8 | Project list, "Ihre Rolle" | Every public project says "Mitwirkende:r" although Clara cannot change anything there and has never joined. | Show a role only for memberships; otherwise "öffentlich". |
| W-9 | Record form (`05-new-record-de.png`) | Every field shows its full help text, often two paragraphs with ISO 8601, ROR, ISIL, PID, DOI, URN. The form with all fields is 7 300 px high (15 500 characters). Repeating sections print label and help twice (legend and entry, `07-term-picker-de.png`). | First sentence visible, rest behind "mehr"; no repeat of the help inside an entry. |
| W-10 | Date fields | Typing `12.11.2026` (how Germans write dates) is accepted and after saving flagged "Wert hat nicht das erwartete Format." without saying which format; the placeholder says JJJJ-MM-TT, the help text "YYYY-MM-DD". | Convert `TT.MM.JJJJ` on blur; name the format in the hint. |
| W-11 | Record header vs. completeness check (`11-completeness-de.png`) | Header: "5 bitte prüfen · 7 Notizen" (12). Check on the same record: "14 Ergebnisse" with other words ("Fehlt", "Bitte prüfen"). Two lists, two counts, no explanation of the difference; the check is at the very bottom of a long page. A result says "Bitte prüfen: Zugangsrecht" but not what to check. | One vocabulary for both; one reason per result in plain words; a link to the check near the header. See AUDIT-16. |
| W-12 | Titles in another language | A title that exists only in the other language is italic and pale (3.56:1 at 14 px, below WCAG AA) in header and sidebar. | Normal style plus a small language mark. |
| W-13 | Publish version (`17b-publish-dialog-de.png`) | "Version 1" → "Etwas ist schiefgelaufen. Bitte erneut versuchen." Retrying never helps: the version may not contain spaces. No hint about the format, no suggestion. | Hint and client-side check ("z. B. 1.0"), suggest the next number; map 422 to the field. |
| W-14 | Choose form version (`19-choose-form-de.png`) | Two forms with the same title cannot be told apart; forms without a published version are offered and then have no version to pick. | Show owner/short name as second line; list only forms with a version. |
| W-15 | Term picker (`08-term-search-de.png`) | Results show the term and a code ("Bronzekrankheit B9C457"). The glossary allows the code as secondary text, but it does not help choosing between similar terms; the place in the thesaurus (shown after picking) would. Tabs wrap to two lines. | Show the parent path instead of the code in results. |
| W-16 | Form/vocabulary overview | Every visitor of a public form reads "Importiert: 150 Felder in 29 Abschnitten, 42 Hinweise" and "Bitte prüfen Sie, ob die Lizenz Ihre Nutzung erlaubt". That is a message for the person who imported. | Show the import summary to owners only. |
| W-17 | Words | "festgeschrieben/fixed" (list, header) is never explained; the project title "KuR-Standardprofil" keeps the word the glossary replaced by "Formular" (seed content; shown as the recommended form in the first dialog). | Tooltip or legend for the state words; ask the form authors about the title. |

### Accessibility

| # | What | Evidence | Fix |
|---|---|---|---|
| A-1 | No skip link; 19 tab stops before the first form control on the record page | tab walk: sidebar toggle → header links → 6 sidebar links → user menu → 4 tabs → … → "Speichern" | "Zum Inhalt springen" as first focusable element. |
| A-2 | 25 buttons with the same accessible name "Hinzufügen" on one record page | accessible-name dump of the form | `aria-label` "Zustandserfassung hinzufügen" (the designer already does this: "Feld bearbeiten: Version"). |
| A-3 | English "Close" in every German dialog (screen-reader text of the shadcn dialog) | text dumps of all dialogs | pass a translated label into `components/ui/dialog.tsx` usage; shadcn files are outside the i18n lint. |
| A-4 | Contrast below AA: sidebar group label "Meine Projekte" 4.26:1 at 12 px; avatar initial and fallback-language titles 3.56:1 | computed over all text nodes; everything else passes, dark mode has no failure | adjust two tokens in the theme; extend `contrast.test.ts` to these pairs. |
| A-5 | Disabled submit without a reason (copy dialog; record "Speichern" on structure errors does explain) | W-5 | keep the button enabled and show the field error. |
| OK | Labels: no input without an accessible name on any visited screen. Keyboard: project dialog submits with Enter; the term picker opens, searches and picks with keyboard only; every element reached in the tab walk shows a focus ring. 390 px: no horizontal scrolling. | | |

### ADR-0023 violations (tier-1 screens)
1. Import errors and license value: raw English server text with IRIs and `prefLabel` (W-3).
2. Record-form help texts carry ISO 8601/ROR/ISIL/PID/DOI/URN: profile content, not UI strings, but it is what tier-1 users read (W-9);
   worth a note in ADR-0023 that help texts of a recommended form are tier-1 text too.
3. "Etwas ist schiefgelaufen" for a predictable validation error (W-13): not technical, but no plain-language way out.
No IRI, CURIE or CRM code was found in any default view of documenting, the designer or setup; "Technical details" holds them.

### Small things that work well (keep)
Create-and-document in one step with the recommended form preselected; empty record list names the next step; fuzzy term search
("Korosion" finds "Korrosion…"); free wording and web address as alternatives in the picker; leave dialog that mentions the draft;
"Formularversion wechseln" explains what happens to existing records; the completeness check never blocks.

## Guidance and onboarding ideas (ranked, as candidate work-package rows)

| Rank | Title | What | Tier | Size | Depends |
|---|---|---|---|---|---|
| 1 | Plain import errors | Error codes from importers and services, i18n texts (de/en), raw text only in "Technical details"; `accept` on file inputs; license "unknown" translated (W-3, W-4, W-13) | strong+review | M | – |
| 2 | Welcome area and first steps | Home for visitors and for users without projects: what the app is, three starting points ("Dokumentieren", "Formular anpassen", "Begriffe pflegen"), link to the example project (W-7, W-8) | cheap | S | – |
| 3 | From form to records: next-step hints | After designer save, after publish, in the empty versions tab: what to do next, with links; "used by N documentation projects" on a form (W-2) | cheap | S | – |
| 4 | Copy dialog like create dialog | Title in the UI language, derived short name under "Advanced", preselected version, visible errors (W-5, W-12, A-5) | cheap | S | – |
| 5 | Help texts that fit a form | First sentence + "more"; no repeated help in entries; date entry `TT.MM.JJJJ`; format named in hints (W-9, W-10) | strong | M | – |
| 6 | One language for hints and check | Same words and counts in record header, list and completeness check; reason per result; jump link (W-11; needs AUDIT-16) | strong | M | AUDIT-16 fix |
| 7 | Accessibility pass | Skip link, distinct button names, translated dialog close, two contrast tokens, contrast test extended (A-1 to A-4) | cheap | S | – |
| 8 | Same chapters in form and designer | One grouping rule (W-6); note to the KuR form authors | cheap | S | – |
| 9 | Guided example (tutorial) | A copy of the example project "to try out" with 4 coach marks: fill a field, pick a term, save, check (backlog item "interactive tutorial") | strong | L | 2 |
| 10 | Adding fields to a form | Decision first (W-1): fields from the data model's classes and properties, or explanation only | strong | L | open question |
