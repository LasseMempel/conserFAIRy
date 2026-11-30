# UI glossary (ADR-0023)

Every model term and its word in the UI, per audience tier. UI strings (de + en) follow this table; reviews check new strings against it.
Domain model, API, code and i18n keys keep the technical names. Status: approved 2026-11-10 (WP-071).

**Names are content.** Project titles, labels of terms, classes, fields and sections come from the data or the user and are
never renamed or translated by the UI; this glossary covers only the app's own words. The app is domain-agnostic: no UI text assumes
"objects" or conservation.

Tiers: **1** documenting and adapting forms (plain language only) · **2** vocabularies (vocabulary words) · **3** ontologies and expert
views (technical terms, each with a one-line explanation where first shown). "Panel" = only inside the closed "Technical details" panel.

## Projects and versions
| Model term | Tier 1 (en / de) | Tier 2 (en / de) | Tier 3 / panel (en / de) |
|---|---|---|---|
| project | project / Projekt | = | = |
| ORCID iD of a person | name + ORCID icon linked to the record, full iD on hover (ADR-0023, Q178) | = | = |
| documentation project | documentation / Dokumentation | = | = |
| create: kind choice | Document / Dokumentieren · Define a form / Formular festlegen · Build a vocabulary / Vokabular aufbauen · Build a data model / Datenmodell aufbauen | = | = |
| profile | form / Formular; in lists: form profile / Formularprofil | = | profile (SHACL shapes) / Profil (SHACL-Shapes) |
| ontology | data model / Datenmodell | = | ontology / Ontologie |
| vocabulary | vocabulary / Vokabular | = | SKOS vocabulary / SKOS-Vokabular |
| release | published version / veröffentlichte Version; short: version / Version | = | release / Release |
| create release | publish version / Version veröffentlichen | = | = |
| pin a profile release | choose the form version / Formularversion wählen | – | pinned profile release / festgelegtes Profil-Release |
| pinned profile | form version / Formularversion | – | = |
| derive | make my own copy / eigene Kopie anlegen | = | derive / ableiten |
| slug | short name / Kurzname (hint: "part of the web address" / „Teil der Webadresse") | = | slug / Slug |
| URI / IRI | web address / Webadresse | = (secondary line) | URI / URI |
| version IRI | web address of the version / Webadresse der Version (technical details only) | = | version IRI / Versions-IRI |
| ontology imports | builds on / baut auf (with the version) | = | owl:imports |
| namespace | – (under "Advanced") web address prefix / Adress-Präfix | = | namespace / Namensraum |
| origin `new` | (no badge) | (no badge) | created in the app / in der App angelegt |
| origin `frozen` | fixed (read-only) / festgeschrieben (nur lesen) | = | frozen / eingefroren |
| origin `continued` | editable / bearbeitbar | = | continued / fortgeführt |
| origin `reused` | own copy / eigene Kopie | = | reused / wiederverwendet |
| status `draft` | not published yet / noch nicht veröffentlicht | = | draft / Entwurf |
| status `released` | published / veröffentlicht | = | released / released |
| visibility private / public | only members / nur Mitglieder · everyone / alle | = | = |

## Records and forms
| Model term | Tier 1 (en / de) | Tier 3 / panel |
|---|---|---|
| record | record / Datensatz | = |
| field (profile field) | field / Feld | path (CRM properties) / Pfad |
| class form (WP-156, WP-158) | page / Seite (each record of it has its own page); list: Pages of the form / Seiten des Formulars · Add a page / Seite hinzufügen | class form (node shape) / Klassenformular |
| class form settings (WP-158) | Settings of this page / Einstellungen dieser Seite — default vocabularies / Standardvokabulare (per kind of term) | `vocabulary_defaults` |
| group (`sh:PropertyGroup`) | chapter / Kapitel; Chapters of the form / Kapitel des Formulars | group |
| inline section (entity field, `inline`) | part / Teil; "As a part with its own fields" / „Als Teil mit eigenen Feldern" | section (`sh:node`) |
| relation of an entity field (ADR-0028 § 3, WP-227: from the pages, never chosen) | part: "“…” is part of this record" / „„…“ ist Teil dieses Datensatzes" · "Give “…” its own page" / „„…“ eine eigene Seite geben"; link stored here: "The link is stored in this record" / „Die Verknüpfung wird in diesem Datensatz gespeichert"; link stored there: "The link is stored in those records" / „… in diesen Datensätzen gespeichert" | Relation (from the pages) / Beziehung (aus den Seiten): `part` · `here` · `there` |
| new class form: pick fields (WP-136) | Fields of "…" / Felder von „…" · Add n fields / n Felder hinzufügen; own fields ticked | = |
| candidates of the built-on data models (WP-136, WP-209, ADR-0029 § 3) | More properties / Weitere Eigenschaften (one collapsed group, source model only in "Technical details") · "Own fields of your data model fit better." / „Eigene Felder Ihres Datenmodells passen besser." | source release |
| reverse relation (inverse step, WP-136) | Reverse relations / Umgekehrte Beziehungen — "relations that point to this kind of thing, read the other way round"; the field is named by the reverse name | `inverse: true` |
| linked records of a linked list (record page) | the list's field label; "+ Add" / „+ Hinzufügen"; empty: None yet. / Noch keine. | `linked` |
| obligation mandatory / conditional / recommended / optional | required / Pflicht · required if applicable / Pflicht, falls zutreffend · recommended / empfohlen · optional / optional | `cfy:obligation` |
| repeatable | can be entered more than once / mehrfach möglich | `sh:maxCount` |
| binding | vocabulary of the field / Vokabular des Feldes | binding (scheme URI) / Bindung |
| concept (as a value) | term / Begriff | concept URI / Konzept-URI |
| manual URI value | web address of a term / Webadresse eines Begriffs | = |
| free text value | own wording / eigene Formulierung | free text (not linked) / Freitext |
| reference `{identifier}` | own ID (e.g. inventory number) / eigene Kennung (z. B. Inventarnummer) | identifier / Identifikator |
| reference `{ref}` | linked record / verknüpfter Datensatz | = |
| search groups of *pick existing* (WP-160) | In this project / In diesem Projekt · In your other projects / In Ihren anderen Projekten · Public / Öffentlich; each hit: name, project title · class | = |
| reference `{uri, label}` / `{uri}` (WP-160) | the stored name (a link); by hand: Enter a web address / Webadresse eingeben · Use this address / Diese Adresse verwenden | URI |
| `sameAs` / `seeAlso` of a record (WP-162, ADR-0028 § 11) | The same thing elsewhere / Dasselbe Ding anderswo — The same thing / Dasselbe Ding · Describes the same thing, not checked / Beschreibt dasselbe Ding, nicht geprüft | `owl:sameAs` / `rdfs:seeAlso` |
| connections of an entry (WP-162, ADR-0028 § 12) | Connections / Verbindungen — per relation "The same thing · 2 records" / „Dasselbe Ding · 2 Datensätze", else "Used in 12 records" / „Verwendet in 12 Datensätzen" with the field's name; Show all / Alle anzeigen | incoming links |
| issues (violation / warning, WP-213) | hints / Hinweise (needs attention / bitte prüfen · note / Hinweis) | = |
| structure error | cannot be saved: … / kann nicht gespeichert werden: … | = |
| SHACL report | completeness check / Vollständigkeitsprüfung | SHACL report / SHACL-Bericht |
| SHACL Violation / Warning / Info | needs attention / bitte prüfen · note / Hinweis · note / Hinweis (same words as the stored issues, WP-213) | Violation / Warning / Info |
| RDF export (Turtle, JSON-LD) | download as linked data (Turtle / JSON-LD) / als Linked Data herunterladen (Turtle / JSON-LD) | = |
| JSON release download | download as JSON / als JSON herunterladen | = |

## Vocabularies (tier 2) and ontologies (tier 3)
| Model term | Tier 2 (en / de) | Tier 3 (en / de) + one-line explanation |
|---|---|---|
| concept | term / Begriff | = |
| prefLabel / altLabel | term / Begriff · other names / Weitere Bezeichnungen (WP-114 D1; all field labels: `resources.properties.*`) | `skos:prefLabel` / `skos:altLabel` in "Technical details" |
| broader / narrower | broader term / Oberbegriff · narrower terms / Unterbegriffe | = |
| definition / scopeNote | definition / Definition · usage note / Verwendungshinweis | = |
| notation | code / Code (secondary) | notation / Notation |
| concept scheme | about this vocabulary / Über dieses Vokabular | concept scheme / Konzeptschema |
| top concept | top term / Oberster Begriff | = |
| deprecated | no longer in use / nicht mehr verwendet | deprecated / veraltet |
| deprecated record with `replaced_by` (WP-163 D1) | replaced / ersetzt — Replaced by … / Ersetzt durch … · Show replaced records / Ersetzte Datensätze anzeigen | = |
| ontology header (`owl:Ontology`) | – | about this data model / Über dieses Datenmodell (WP-040) |
| class | – | class / Klasse — "a kind of thing the data model describes, e.g. an object or an intervention" |
| property | – | property / Eigenschaft — "a relation or value the data model allows between things" |
| domain / range | – | applies to / gilt für · value / Wert |
| value type of a property (`owl:DatatypeProperty`/`owl:ObjectProperty` + `rdfs:range`, WP-124) | – | "What is entered here?" / „Was wird hier eingetragen?" — Text / Text · Whole number / Ganze Zahl · Decimal number / Dezimalzahl · Date / Datum · Yes/no / Ja/Nein · Web address / Webadresse · A term from a vocabulary / Ein Begriff aus einem Vokabular · Another thing / Ein anderes Ding · Something else (as imported) / Etwas anderes (wie importiert); detail: "Value: date" / „Wert: Datum"; OWL type and XSD address only in "Technical details" |
| term class (subclass of `crm:E55_Type`/`skos:Concept`, ADR-0029 § 4) | – | kind of term / Art von Begriff · checkbox "Its entries are terms from a vocabulary" / „Ihre Einträge sind Begriffe aus einem Vokabular"; detail "Entries: terms from a vocabulary" / „Einträge: Begriffe aus einem Vokabular" |
| replace a published property (deprecate + `replaced_by`, WP-124 D4) | – | Replace by a new property / Durch eine neue Eigenschaft ersetzen |
| inverseOf (WP-133) | – | reverse name / Umkehrname — "the same relation read the other way round, e.g. *made by* ↔ *made*"; shown on both properties, stored once |
| subClassOf / subPropertyOf (WP-159) | – | based on / basiert auf — "what this class or property is a kind of, in this or another data model"; button "Based on …" / „Basiert auf …"; dialog "What is this class a kind of?" / „Wovon ist diese Klasse eine Art?"; a top-level entry of a model notes "a kind of X (model)" / „eine Art von X (Modell)"; adding a model: "This data model will also build on …" / „Dieses Datenmodell baut dann auch auf … auf." |
| equivalentClass / equivalentProperty (WP-133) | – | same as / Gleich wie — "the same class or property in another data model" |
| element taken from a built-on ontology (WP-119) | – | Take from … / Aus … übernehmen · Remove from this data model / Aus diesem Datenmodell entfernen · "already in this data model" / „bereits in diesem Datenmodell" — "used here as it is in the data model this one builds on; read-only" |

## Import (tier 1 default path, tier 3 detail)
| Model term | Tier 1 (en / de) |
|---|---|
| import mode question (ADR-0020) | "Do you want to change it here?" / „Möchten Sie es hier ändern?" — No, keep as imported (recommended) / Nein, unverändert übernehmen (empfohlen) · Yes, keep working on it / Ja, hier weiterbearbeiten |
| import report | summary line: "1024 terms imported, 2 notes" / „1024 Begriffe importiert, 2 Hinweise"; key table in the panel |
| dry run | check file / Datei prüfen |
| three-file setup | set up from files / Aus Dateien einrichten |
