# Beschreibung lang

conserFAIRy ist die webbasierte Anwendung zur praktischen Nutzung und Weiterentwicklung des Conservation Data Frameworks (CDF). Als benutzerfreundliche Schnittstelle übersetzt sie das konzeptionelle Schema des CDF in konkrete Arbeitsprozesse der restauratorischen Dokumentation. Die Anwendung ermöglicht es Fachanwender:innen, Berichte strukturiert, standardkonform und semantisch angereichert zu erfassen, aufzubereiten und langfristig nutzbar zu machen.

Im Zentrum steht die kollaborative Arbeit an Terminologien: conserFAIRy unterstützt die gemeinschaftliche Diskussion, Moderation und Weiterentwicklung SKOS-basierter Vokabulare. Durch niedrigschwelliges Vokabularmanagement, Validierungsfunktionen und Visualisierungen können Fachcommunities ihre Begriffe schrittweise abstimmen und konsolidieren.

Auf Basis des im CDF definierten Metadatenschemas für die Dokumentation von Konservierungs- und Restaurierungsmaßnahmen (kurz: KuR-MDS) bietet conserFAIRy zudem eine geführte, schema-basierte Eingabe und Aufbereitung tabellarischer, relationaler Dokumentationsdaten. So wird sichergestellt, dass die erfassten Informationen den community-getragenen Standards entsprechen und semantisch anschlussfähig sind. Die so strukturierten Daten können schließlich interoperabel in übergeordnete Infrastrukturen wie den NFDI4Objects Knowledge Graph überführt werden.

Damit fungiert conserFAIRy als operative Brücke zwischen dem konzeptionellen Rahmen des CDF und seiner praktischen Anwendung in der restauratorischen Fachpraxis sowie in übergreifenden Forschungsdateninfrastrukturen.

# Beschreibung kurz

conserFAIRy ist die webbasierte Anwendung zur praktischen Nutzung und Weiterentwicklung des Conservation Data Frameworks (CDF). Sie dient als zentrale Schnittstelle, über die Fachanwender:innen Terminologien gemeinschaftlich diskutieren, moderieren und weiterentwickeln können.

Auf Basis des CDF-Metadatenschemas unterstützt conserFAIRy eine geführte, schema-basierte Eingabe und Aufbereitung tabellarischer Dokumentationsdaten nach dem Community-Standard. Die so strukturierten Daten können anschließend interoperabel in den NFDI4Objects Knowledge Graph überführt werden.

# Detaillierte Beschreibung

conserFAIRy ist ein webbasierte Pilot-Umgebung zur praktischen Nutzung und Weiterentwicklung des Conservation Data Frameworks (CDF). Es unterstützt Restaurator:innen dabei, konservatorische Dokumentationsdaten standardkonform zu erfassen, zu validieren und interoperabel bereitzustellen sowie die zugrunde liegenden Fachvokabulare gemeinschaftlich zu pflegen.
Zielgruppe

Die Anwendung richtet sich an Restaurator:innen in Museen, Sammlungen und Denkmalpflege sowie an freiberuflich Tätige. Sie ist für eine institutionsübergreifende, auch internationale Nutzung ausgelegt und so konzipiert, dass keine vertieften technischen Kenntnisse erforderlich sind.
Erforderliche Kompetenzen

Nutzende benötigen grundlegende Computerkenntnisse:
-	Arbeiten mit Tabellenkalkulationen (z. B. Excel, CSV)
-	Ausfüllen webbasierter Formulare
-	Navigation innerhalb einer Webanwendung
-	(Semantische Technologien (RDF, Ontologien etc.) sind vollständig in der Anwendung gekapselt und müssen nicht verstanden oder bedient werden.)
Datentypen, -formate und -standards

Die Anwendung unterstützt die Erfassung aller im KuR-MDS definierten Pflichtmetadaten zu Objekten, konservatorischen Ereignissen und zugehörigen Kontextinformationen.
-	Datentypen: strukturierte Objekt- und Maßnahmenmetadaten, Textbeschreibungen konservatorischer Maßnahmen, URIs aus kontrollierten Vokabularen
-	Input-Formate: tabellarische Daten (CSV, Excel) sowie Freitext für Maßnahmenbeschreibungen
-	Standards: KuR-Metadatenschema mit SKOS-basierten Vokabularen; interne semantische Repräsentation als RDF mit validierten Datenstrukturen
-	Output: standardkonforme CSV-Dateien sowie RDF-Graphen; letztere können in Repositorien übertragen und in den NFDI4Objects Knowledge Graph integriert werden

## Anwendungsbeispiel / User Journey
1.	Eine Restauratorin meldet sich in conserFAIRy an und durchsucht dort bereits enthaltene Vokabulare.
2.	Sie kommentiert oder diskutiert Begriffe innerhalb eines Vokabulars oder legt ein neues Vokabular an.
3.	Für die Dokumentation einer ihrer durchgeführten Restaurierungsarbeiten wählt sie den Minimaldatensatz (Pflichtfelder) des KuR-MDS     aus, erweitert ihn um für sie wichtige optionale Felder und wählte zugehörige Vokabulare aus.
4.	Sie erfasst Daten entweder über ein geführtes Webformular oder lädt eine standardisierte CSV-Tabelle hoch.
5.	Die Anwendung erlaubt die Auswahl von Normdaten aus Hierarchiebäumen, prüft die Eingaben automatisch und meldet Validierungsfehler.
6.	Die Daten können als standardkonforme CSV oder als RDF exportiert werden.
7.	Freigegebene Datensätze werden in ein Repositorium übertragen und von dort in den NFDI4Objects Knowledge Graph integriert.

## Reifegrad / Dienstcharakter
conserFAIRy wird ein Pilotdienst, der aus drei bestehenden Prototypen hervorgegangen ist:
1.	einem Prototypen zur Umwandlung tabellarischer Daten in SKOS-Vokabulare (https://n4o-rse.github.io/ta4-conservation-dev/),
2.	einer Mockuppage für KuR-MDS-konforme Metadatenerfassung in Formularfeldern (https://conservationdata.github.io/docu/#/),
3.	einer Testanwendung zur automatisierten Erkennung von Fachbegriffen in Restaurierungsberichten (https://lassemempel.github.io/ReportAnnotator/#/).
Der Pilot wird diese Funktionen in eine gemeinsame, community-orientierte Webanwendung integrieren.
