#!/usr/bin/env python3
"""build.py  kur-mapping.csv (+ kur-bindings.csv)  ->  kur-ontologie.ttl + kur-shapes.ttl

Aufruf:  python3 build.py kur-mapping.csv ../seeds/kur-ontologie.ttl ../seeds/kur-shapes.ttl
Die Shapes folgen docs/import-formats.md § SHACL profile (Profil-Header, ein Property-Shape je Pfadschritt, cfy:-Annotationen).
kur-bindings.csv (gleiches Verzeichnis) ordnet Begriffsfeldern Vokabular-Zweige zu (cfy:binding).
conceptsData.csv (gleiches Verzeichnis, Tabelle des Metadatenschemas) liefert in der Spalte `type` die Eingabeart (WP-069):
date (muss wertart Datum sein), checkbox -> xsd:boolean + dash:BooleanSelectEditor (Ja/Nein/keine Angabe),
radio -> Auswahlfeld mit sh:in aus Options-IRIs im Shapes-Namensraum, rdfs:label de (aus der Tabelle) + en (OPTION_EN).
scheme.ttl (gleiches Verzeichnis, Original-Metadatenschema) liefert den Verpflichtungsgrad je Notation (ocmp:JYGNTK):
Pflicht / bedingte Pflicht / empfohlen / optional -> cfy:mandatory / conditional / recommended / optional (ADR-0010).
Zeilen ohne Eintrag im Schema (eigene +-Zeilen) nehmen verpflichtend ja/nein -> mandatory/optional.
Die CSV ist die Quelle. Aenderungen am Mapping (Pfade, Pflicht, Wiederholbarkeit) macht man dort
und erzeugt beide Dateien neu.

Seiten (Klassenformulare, ADR-0028 § 3, docs/import-formats.md § SHACL profile): Spalte `mode` der Knotenzeilen:
  part = Teil des Elternknotens (Abschnitt, inline) | list = verknuepfte Liste (eigene Datensaetze, Rueckverweis wird erzeugt)
  | pick = vorhandenen Datensatz auswaehlen | leer ohne Elternklasse = Standardseite (Objekt).
  Jede Seite wird ein cfy:rootShape, benannt nach ihrer Klasse. Die Spalte `kennung` wird nicht gelesen (ADR-0031 § 3, Q139).
  Ein Verweis-Feld auf die Klasse einer Seite wird eine Beziehung (sh:node auf deren Shape, cfy:nesting cfy:reference).
  Eine Klasse darf unter mehreren Elternseiten eine verknuepfte Liste sein: eine Knotenzeile je Elternseite, jede mit eigenem
  Property (eigener Rueckverweis); Definition und Labels der Klasse kommen aus ihrer ersten Knotenzeile.

Beziehungen (WP-182): kur-relations.csv (gleiches Verzeichnis) definiert jedes kur:-Objektproperty der Pfade (Label de/en,
CRM- oder CRMsci-Superproperty, Definition). Domain und Range werden aus den Pfaden gesammelt, die es benutzen (eine Klasse oder
owl:unionOf, ADR-0029 § 5). Ein kur:-Property im Pfad ohne Zeile dort (und ohne Feldzeile mit kur_property) bricht ab, ebenso
eine unbenutzte Zeile. kur_property in kur-mapping.csv bleibt fuer die Felder mit eigener Definition (meist Literale, crm:P3).

Pfad-Syntax in den Spalten pfad_zum_knoten / pfad_im_knoten:
  Hop       :  [^]Property>Klasse[*]      Hops getrennt durch |
  ^         :  inverse Richtung
  *         :  an diesem Hop haengt die Kardinalitaet des Feldes (Pflicht / Wiederholbarkeit)
  Klasse    :  E21, E52 ...  |  sci:S13 (CRMsci)  |  kur:Name  |  L = Literal
  Property  :  P14, P82a ... |  sci:O5            |  kur:name
"""

import csv, json, os, re, sys
from collections import defaultdict
from rdflib import Graph, Namespace, URIRef, Literal, BNode, RDF, RDFS, OWL, XSD
from rdflib.namespace import SKOS, DCTERMS
from rdflib.collection import Collection

SRC, OUT_ONT, OUT_SH = sys.argv[1:4]
KUR = Namespace("https://www.w3id.org/conservation/terms/ontology/")
CRM = Namespace("http://www.cidoc-crm.org/cidoc-crm/")
SCI = Namespace("http://www.cidoc-crm.org/extensions/crmsci/")
SH = Namespace("http://www.w3.org/ns/shacl#")

CRM_NAMES = {}  # kurz -> lokaler Name (Property/Klasse)


def crm_local(code, label_map):
    return label_map[code]


# Klassen- und Property-Lokalnamen (nur die verwendeten)
CLASS_NAMES = {
    "E1": "E1_CRM_Entity",
    "E3": "E3_Condition_State",
    "E7": "E7_Activity",
    "E11": "E11_Modification",
    "E13": "E13_Attribute_Assignment",
    "E14": "E14_Condition_Assessment",
    "E21": "E21_Person",
    "E22": "E22_Human-Made_Object",
    "E29": "E29_Design_or_Procedure",
    "E30": "E30_Right",
    "E31": "E31_Document",
    "E33": "E33_Linguistic_Object",
    "E35": "E35_Title",
    "E39": "E39_Actor",
    "E41": "E41_Appellation",
    "E42": "E42_Identifier",
    "E52": "E52_Time-Span",
    "E53": "E53_Place",
    "E55": "E55_Type",
    "E56": "E56_Language",
    "E57": "E57_Material",
    "E65": "E65_Creation",
    "E73": "E73_Information_Object",
    "E74": "E74_Group",
    "E8": "E8_Acquisition",
    "E12": "E12_Production",
    "E5": "E5_Event",
    "E16": "E16_Measurement",
    "E54": "E54_Dimension",
    "E58": "E58_Measurement_Unit",
    "E63": "E63_Beginning_of_Existence",
}
PROP_NAMES = {
    "P1": "P1_is_identified_by",
    "P2": "P2_has_type",
    "P3": "P3_has_note",
    "P4": "P4_has_time-span",
    "P5": "P5_consists_of",
    "P7": "P7_took_place_at",
    "P9": "P9_consists_of",
    "P14": "P14_carried_out_by",
    "P16": "P16_used_specific_object",
    "P17": "P17_was_motivated_by",
    "P24": "P24_transferred_title_of",
    "P32": "P32_used_general_technique",
    "P33": "P33_used_specific_technique",
    "P35": "P35_has_identified",
    "P45": "P45_consists_of",
    "P55": "P55_has_current_location",
    "P67": "P67_refers_to",
    "P70": "P70_documents",
    "P72": "P72_has_language",
    "P82": "P82_at_some_time_within",
    "P82a": "P82a_begin_of_the_begin",
    "P82b": "P82b_end_of_the_end",
    "P94": "P94_has_created",
    "P102": "P102_has_title",
    "P104": "P104_is_subject_to",
    "P10": "P10_falls_within",
    "P12": "P12_occurred_in_the_presence_of",
    "P31": "P31_has_modified",
    "P34": "P34_concerned",
    "P39": "P39_measured",
    "P40": "P40_observed_dimension",
    "P44": "P44_has_condition",
    "P90": "P90_has_value",
    "P91": "P91_has_unit",
    "P92": "P92_brought_into_existence",
    "P129": "P129_is_about",
    "P140": "P140_assigned_attribute_to",
    "P183": "P183_ends_before_the_start_of",
    "P105": "P105_right_held_by",
    "P108": "P108_has_produced",
    "P125": "P125_used_object_of_type",
    "P141": "P141_assigned",
    "P190": "P190_has_symbolic_content",
}
SCI_CLASS = {
    "S10": "S10_Material_Substantial",
    "S27": "S27_Observation",
    "S2": "S2_Sample_Taking",
    "S13": "S13_Sample",
    "S11": "S11_Amount_of_Matter",
}
SCI_PROP = {"O5": "O5_removed", "O3": "O3_sampled_from"}
# Inverse Properties tragen im CRM den Namen <Pxx>i_<inverse>; fuer SHACL genuegt sh:inversePath mit dem direkten Property.


def cls_iri(c):
    if c.startswith("kur:"):
        return KUR[c[4:]]
    if c.startswith("sci:"):
        return SCI[SCI_CLASS[c[4:]]]
    return CRM[CLASS_NAMES[c]]


def prop_iri(p):
    if p.startswith("kur:"):
        return KUR[p[4:]]
    if p.startswith("sci:"):
        return SCI[SCI_PROP[p[4:]]]
    return CRM[PROP_NAMES[p]]


def parse_hops(spec):
    out = []
    for h in [x for x in spec.split("|") if x]:
        star = h.endswith("*")
        h = h.rstrip("*")
        p, c = h.split(">")
        inv = p.startswith("^")
        p = p.lstrip("^")
        out.append(dict(prop=p, cls=c, inv=inv, star=star))
    return out


rows = list(csv.DictReader(open(SRC, encoding="utf-8")))
yes = lambda v: v.strip().lower() == "ja"

# Verpflichtungsgrad aus dem Original-Metadatenschema, verknuepft ueber die Notation
OCMP = Namespace("https://www.w3id.org/objectcore/terminology/")
LEVELS = {
    "pflicht": "mandatory",
    "bedingte pflicht": "conditional",
    "empfohlen": "recommended",
    "optional": "optional",
    "optionale": "optional",
    "(optional)": "optional",
}
REQUIRING = ("mandatory", "recommended")  # sh:minCount 1 (ADR-0010)
scheme = Graph().parse(os.path.join(os.path.dirname(os.path.abspath(SRC)), "scheme.ttl"))
SCHEME_LEVEL = {
    str(n): LEVELS[str(v).strip().lower()]
    for c, v in scheme.subject_objects(OCMP.JYGNTK)
    for n in scheme.objects(c, SKOS.notation)
}
for r in rows:
    lv = SCHEME_LEVEL.get(r["notation"])
    if lv is not None and yes(r["verpflichtend"]) != (lv == "mandatory"):
        sys.exit(f"{r['notation']}: verpflichtend={r['verpflichtend']} widerspricht dem Schema ({lv})")

# Eingabeart je Notation aus conceptsData.csv (Spalte type, JSON); unbekannte Arten oder Widersprueche brechen ab
OPTION_EN = {
    "vor Eingriff": "before intervention",
    "nach Eingriff": "after intervention",
    "zwischen Eingriff": "during intervention",
    "Monitoring": "monitoring",
}
INPUT = {}
for c in csv.DictReader(
    open(
        os.path.join(os.path.dirname(os.path.abspath(SRC)), "conceptsData.csv"),
        encoding="utf-8",
    )
):
    if c["type"].strip():
        INPUT[c["notation"]] = json.loads(c["type"])
mapped = {r["notation"]: r for r in rows}
for n, t in INPUT.items():
    r = mapped.get(n)
    if r is None:
        sys.exit(f"{n}: Eingabeart {t['type']} ohne Zeile in kur-mapping.csv")
    if t["type"] == "date" and r["wertart"] != "Datum":
        sys.exit(f"{n}: type date, aber wertart {r['wertart']!r}")
    if t["type"] == "checkbox" and not (
        r["wertart"] == "Literal" and t.get("true-value") == "Ja" and t.get("false-value") == "Nein"
    ):
        sys.exit(f"{n}: checkbox nur fuer Literal-Felder mit Ja/Nein")
    if t["type"] == "radio" and (
        r["wertart"] != "IRI" or not t.get("options") or any(o not in OPTION_EN for o in t["options"])
    ):
        sys.exit(f"{n}: radio braucht wertart IRI und Optionen mit englischem Label in OPTION_EN")
    if t["type"] not in ("date", "checkbox", "radio"):
        sys.exit(f"{n}: unbekannte Eingabeart {t['type']!r}")


def obligation(r):
    """Verpflichtungsgrad einer Zeile: gesetzt (Alternativen), aus dem Schema, sonst aus verpflichtend ja/nein."""
    return r.get("stufe") or SCHEME_LEVEL.get(r["notation"]) or ("mandatory" if yes(r["verpflichtend"]) else "optional")


# Alternativen (mehrere Pfade oder Klassen fuer ein Feld) fordern einzeln nichts: Pflicht wird bedingte Pflicht, empfohlen optional
ALTERNATIVE = {"mandatory": "conditional", "recommended": "optional"}

# =====================================================================
# 1. ONTOLOGIE
# =====================================================================
o = Graph()
for pfx, ns in (
    ("kur", KUR),
    ("crm", CRM),
    ("crmsci", SCI),
    ("owl", OWL),
    ("rdfs", RDFS),
    ("skos", SKOS),
    ("dcterms", DCTERMS),
    ("xsd", XSD),
):
    o.bind(pfx, ns)
ONT = URIRef(str(KUR).rstrip("/"))
o.add((ONT, RDF.type, OWL.Ontology))
o.add(
    (
        ONT,
        DCTERMS.title,
        Literal("Konservierungs- und Restaurierungsontologie (kur) – Entwurf", lang="de"),
    )
)
o.add(
    (
        ONT,
        DCTERMS.title,
        Literal("Conservation and Restoration Ontology (kur) – draft", lang="en"),
    )
)
o.add(
    (
        ONT,
        RDFS.comment,
        Literal(
            "Dünne CIDOC-CRM-Anwendungsontologie: kur-Klassen sind Spezialisierungen von CRM/CRMsci-Klassen und dienen als Ziel für SHACL-Shapes und Formulare. Das Vokabular (Restaurierungsthesaurus, AAT usw.) ist bewusst nicht enthalten. Quelle des Mappings: Konservierungs-Metadatenschema (https://www.w3id.org/conservation/terms/metadata).",
            lang="de",
        ),
    )
)
o.add((ONT, OWL.versionInfo, Literal("0.2-entwurf")))
o.add((ONT, DCTERMS.license, URIRef("https://creativecommons.org/licenses/by/4.0/")))
o.add((ONT, OWL.imports, URIRef("http://www.cidoc-crm.org/cidoc-crm/")))
o.add((ONT, OWL.imports, URIRef("http://www.cidoc-crm.org/extensions/crmsci/")))

NODES = [r for r in rows if r["zeilentyp"] in ("Knoten", "Knoten+Feld") and r["kur_klasse"]]
cdef = {}  # kur-Klasse -> erste Knotenzeile (Definition); weitere Zeilen derselben Klasse sind weitere Elternseiten
for r in NODES:
    cdef.setdefault(r["kur_klasse"][4:], r)
for name, r in cdef.items():
    c = KUR[name]
    o.add((c, RDF.type, OWL.Class))
    for sup in [s.strip() for s in r["cidoc_klassen"].split(";") if s.strip()]:
        ns, local = sup.split(":")
        if ns == "crm":
            o.add((c, RDFS.subClassOf, CRM[CLASS_NAMES[local]]))
        else:
            o.add((c, RDFS.subClassOf, SCI[SCI_CLASS[local.split("_")[0]]]))
    o.add((c, RDFS.label, Literal(r["label_de"], lang="de")))
    if r["label_en"]:
        o.add((c, RDFS.label, Literal(r["label_en"], lang="en")))
    if r["definition_de"]:
        o.add((c, SKOS.definition, Literal(r["definition_de"], lang="de")))
    if r["schema_uri"]:
        o.add((c, RDFS.seeAlso, URIRef(r["schema_uri"])))
    if r["anmerkung"]:
        o.add((c, RDFS.comment, Literal(r["anmerkung"], lang="de")))
# kur-Beziehungen (kur-relations.csv): Domain und Range aus den Pfaden, die sie benutzen (ADR-0029 § 5)
RELATIONS = {
    r["kur_property"]: r
    for r in csv.DictReader(
        open(
            os.path.join(os.path.dirname(os.path.abspath(SRC)), "kur-relations.csv"),
            encoding="utf-8",
        )
    )
}
FIELD_PROPS = {r["kur_property"] for r in rows if r["kur_property"]}
if RELATIONS.keys() & FIELD_PROPS:
    sys.exit(f"in kur-relations.csv und als kur_property definiert: {sorted(RELATIONS.keys() & FIELD_PROPS)}")
USES = defaultdict(lambda: (set(), set()))  # kur-Property -> (Domain-Klassen, Range-Klassen)


def collect(start, spec, where):
    for alt in spec.split("||"):
        cls = start
        for h in parse_hops(alt):
            if h["prop"].startswith("kur:"):
                if h["prop"] not in RELATIONS and h["prop"] not in FIELD_PROPS:
                    sys.exit(f"{where}: {h['prop']} fehlt in kur-relations.csv")
                for c in h["cls"].split("/"):
                    if h["prop"] in RELATIONS and c == "L":
                        sys.exit(f"{where}: {h['prop']} ist eine Beziehung, kein Literal-Feld")
                    USES[h["prop"]][0].add(c if h["inv"] else cls)
                    USES[h["prop"]][1].add(cls if h["inv"] else c)
            cls = h["cls"]


for r in NODES:
    if r["eltern_klasse"]:
        collect(r["eltern_klasse"], r["pfad_zum_knoten"], r["notation"])
for r in rows:
    if r["zeilentyp"] in ("Feld", "Knoten+Feld") and r["pfad_im_knoten"]:
        collect(r["feld_klasse"], r["pfad_im_knoten"], r["notation"])
if unused := sorted(set(RELATIONS) - set(USES)):
    sys.exit(f"kur-relations.csv: unbenutzte Zeilen {unused}")
_obnodes = iter(range(10**6))


def classes(names):
    """Eine Klasse oder owl:unionOf (sortiert, Blank Nodes in Erzeugungsreihenfolge benannt: byte-gleich, Q114)."""
    iris = sorted({cls_iri(c) for c in names}, key=str)
    if len(iris) == 1:
        return iris[0]
    u, lst = BNode(f"u{next(_obnodes):05d}"), BNode(f"u{next(_obnodes):05d}")
    o.add((u, RDF.type, OWL.Class))
    o.add((u, OWL.unionOf, lst))
    Collection(o, lst, iris)
    return u


def super_iri(code):
    ns, local = code.split(":")
    return SCI[SCI_PROP[local]] if ns == "crmsci" else CRM[PROP_NAMES[local]]


for name, r in RELATIONS.items():
    p = KUR[name[4:]]
    o.add((p, RDF.type, OWL.ObjectProperty))
    if r["cidoc_property_super"]:
        o.add((p, RDFS.subPropertyOf, super_iri(r["cidoc_property_super"])))
    o.add((p, RDFS.domain, classes(USES[name][0])))
    o.add((p, RDFS.range, classes(USES[name][1])))
    o.add((p, RDFS.label, Literal(r["label_de"], lang="de")))
    o.add((p, RDFS.label, Literal(r["label_en"], lang="en")))
    if r["definition_de"]:
        o.add((p, SKOS.definition, Literal(r["definition_de"], lang="de")))
# kur-Properties (Felder mit eigenem Property)
for r in rows:
    if r["kur_property"] and r["zeilentyp"] in ("Feld", "Knoten+Feld"):
        p = KUR[r["kur_property"][4:]]
        hops = parse_hops(r["pfad_im_knoten"])
        last = hops[-1]
        literal = last["cls"] == "L"
        o.add((p, RDF.type, OWL.DatatypeProperty if literal else OWL.ObjectProperty))
        if r["cidoc_property_super"]:
            o.add((p, RDFS.subPropertyOf, super_iri(r["cidoc_property_super"])))
        o.add((p, RDFS.domain, KUR[r["feld_klasse"][4:]]))
        if not literal:
            o.add((p, RDFS.range, cls_iri(last["cls"])))
        else:
            o.add((p, RDFS.range, RDFS.Literal))
        o.add((p, RDFS.label, Literal(r["label_de"], lang="de")))
        if r["label_en"]:
            o.add((p, RDFS.label, Literal(r["label_en"], lang="en")))
        if r["definition_de"]:
            o.add((p, SKOS.definition, Literal(r["definition_de"], lang="de")))
        o.add((p, RDFS.seeAlso, URIRef(r["schema_uri"])))
        if r["anmerkung"]:
            o.add((p, RDFS.comment, Literal(r["anmerkung"], lang="de")))
o.serialize(OUT_ONT, format="turtle")

# =====================================================================
# 2. SHACL-Profil (docs/import-formats.md § SHACL profile)
# =====================================================================
from rdflib.namespace import DCTERMS as DCT

CFY = Namespace("https://www.w3id.org/conserfairy/ns/profile#")
DASH = Namespace("http://datashapes.org/dash#")
QUDT = Namespace("http://qudt.org/vocab/unit/")
SHP = Namespace("https://www.w3id.org/conservation/terms/shapes/")
s = Graph()
_bnodes = iter(range(10**6))


def bnode():
    """Blank nodes in Erzeugungsreihenfolge benannt: zwei Laeufe serialisieren byte-gleich (Q114)."""
    return BNode(f"b{next(_bnodes):05d}")


for pfx, ns in (
    ("kur", KUR),
    ("crm", CRM),
    ("crmsci", SCI),
    ("sh", SH),
    ("rdfs", RDFS),
    ("xsd", XSD),
    ("cfy", CFY),
    ("dash", DASH),
    ("dcterms", DCT),
    ("owl", OWL),
    ("unit", QUDT),
    ("kurshape", SHP),
):
    s.bind(pfx, ns)

# Profil-Header
PROFILE = URIRef(str(SHP).rstrip("/"))
s.add((PROFILE, RDF.type, CFY.Profile))
s.add((PROFILE, DCT.title, Literal("KuR-Standardprofil", lang="de")))
s.add((PROFILE, DCT.title, Literal("KuR standard profile", lang="en")))
s.add((PROFILE, DCT.license, URIRef("https://creativecommons.org/licenses/by/4.0/")))
s.add((PROFILE, OWL.versionInfo, Literal("0.4")))
s.add((PROFILE, CFY.ontology, ONT))

# Einheiten je Maß-Knoten (sh:in, Auswahlfeld)
LENGTH = [QUDT.MilliM, QUDT.CentiM, QUDT.M]
UNITS = {
    "Hoehe": LENGTH,
    "Breite": LENGTH,
    "Tiefe": LENGTH,
    "Durchmesser": LENGTH,
    "Masse": [QUDT.GM, QUDT.KiloGM],
    "Arbeitsaufwand": [QUDT.MIN, QUDT.HR, QUDT.DAY],
}
UNIT_LABELS = {
    QUDT.MilliM: ("Millimeter (mm)", "millimetre (mm)"),
    QUDT.CentiM: ("Zentimeter (cm)", "centimetre (cm)"),
    QUDT.M: ("Meter (m)", "metre (m)"),
    QUDT.GM: ("Gramm (g)", "gram (g)"),
    QUDT.KiloGM: ("Kilogramm (kg)", "kilogram (kg)"),
    QUDT.MIN: ("Minuten", "minutes"),
    QUDT.HR: ("Stunden", "hours"),
    QUDT.DAY: ("Tage", "days"),
}
for unit, (de, en) in UNIT_LABELS.items():  # Labels der Auswahl-Optionen (WP-069)
    s.add((unit, RDFS.label, Literal(de, lang="de")))
    s.add((unit, RDFS.label, Literal(en, lang="en")))
DATATYPES = {"Zahl": XSD.decimal, "Datum": XSD.date}

bindings_file = os.path.join(os.path.dirname(os.path.abspath(SRC)), "kur-bindings.csv")
BINDINGS = (
    {b["notation"]: b for b in csv.DictReader(open(bindings_file, encoding="utf-8"))}
    if os.path.exists(bindings_file)
    else {}
)

order = {r["notation"]: (i + 1) * 10 for i, r in enumerate(rows)}
by_notation = {r["notation"]: r for r in rows}

# Gruppen: sh:PropertyGroup je Zeile 'Gruppe'; ein Feld gehoert zur naechsten Gruppe ueber eltern_notation
groups = {}
for r in rows:
    if r["zeilentyp"] == "Gruppe":
        g_ = SHP["Group" + r["notation"]]
        groups[r["notation"]] = g_
        s.add((g_, RDF.type, SH.PropertyGroup))
        s.add((g_, SH.order, Literal(order[r["notation"]])))
        s.add((g_, RDFS.label, Literal(r["label_de"], lang="de")))
        if r["label_en"]:
            s.add((g_, RDFS.label, Literal(r["label_en"], lang="en")))


def group_of(r):
    seen = set()
    n = r["eltern_notation"]
    while n and n not in seen:
        seen.add(n)
        if n in groups:
            return groups[n]
        n = by_notation.get(n, {}).get("eltern_notation", "")
    return None


node_rows = {n: r for n, r in cdef.items()}
for r in NODES:
    if r["mode"] != node_rows[r["kur_klasse"][4:]]["mode"]:
        sys.exit(f"{r['notation']}: alle Knotenzeilen einer Klasse brauchen denselben mode")
    if r["mode"] not in ("part", "list", "pick", ""):
        sys.exit(f"{r['notation']}: unbekannter mode {r['mode']!r}")
    if r is not node_rows[r["kur_klasse"][4:]] and r["mode"] != "list":
        sys.exit(f"{r['notation']}: nur eine verknuepfte Liste darf mehrere Elternseiten haben")
# Seiten (Klassenformulare): list/pick und Knoten ohne Elternklasse. Keine Seite ist Startseite (WP-172); sh:order gibt die
# Reihenfolge der Seiten: der Hub (Knoten ohne Elternklasse und ohne mode, das Objekt) vorn, dann in Tabellenreihenfolge
ROOTS = sorted(
    (n for n, r in node_rows.items() if r["mode"] in ("list", "pick") or not r["eltern_klasse"]),
    key=lambda n: bool(node_rows[n]["mode"] or node_rows[n]["eltern_klasse"]),
)
for r in NODES:
    if r["mode"] == "list" and r["eltern_klasse"][4:] not in ROOTS:
        sys.exit(f"{r['notation']}: eine verknuepfte Liste haengt nur an einer Seite")
for place, n in enumerate(ROOTS):
    s.add((PROFILE, CFY.rootShape, SHP[n + "Shape"]))
    s.add((SHP[n + "Shape"], SH.order, Literal(place)))
children = defaultdict(list)  # Elternklasse -> [Knotenzeile]
fields = defaultdict(list)  # Knotenklasse -> [Feldzeile]
for r in rows:
    if r["zeilentyp"] in ("Knoten", "Knoten+Feld") and r["eltern_klasse"]:
        children[r["eltern_klasse"][4:]].append(r)
    if r["zeilentyp"] in ("Feld", "Knoten+Feld") and r["pfad_im_knoten"]:
        fields[r["feld_klasse"][4:]].append(r)


class Hop:
    """Ein Pfadschritt (Property, Klasse, Richtung); `row` ist gesetzt, wenn hier ein Feld endet."""

    def __init__(self, prop, cls, inv):
        self.prop, self.cls, self.inv = prop, cls, inv
        self.min = 0
        self.max = 1
        self.kids = {}
        self.row = None
        self.kind = ""
        self.node = None


def add_field(trie, r):
    if "||" in r["pfad_im_knoten"]:  # alternative Pfade: je ein optionales, wiederholbares Feld
        for alt in r["pfad_im_knoten"].split("||"):
            add_field(
                trie,
                dict(
                    r,
                    pfad_im_knoten=alt,
                    stufe=ALTERNATIVE.get(obligation(r), obligation(r)),
                    wiederholbar="ja",
                ),
            )
        return
    hops = parse_hops(r["pfad_im_knoten"])
    if "/" in hops[-1]["cls"]:  # Klassen-Alternativen: je ein qualifiziertes, optionales Feld
        for c in hops[-1]["cls"].split("/"):
            last = dict(hops[-1], cls=c)
            spec = "|".join(
                ("^" if h["inv"] else "") + h["prop"] + ">" + h["cls"] + ("*" if h["star"] else "")
                for h in hops[:-1] + [last]
            )
            add_field(
                trie,
                dict(
                    r,
                    pfad_im_knoten=spec,
                    stufe=ALTERNATIVE.get(obligation(r), obligation(r)),
                    label_de=f"{r['label_de']} ({c[4:]})",
                    label_en=f"{r['label_en']} ({c[4:]})" if r["label_en"] else "",
                ),
            )
        return
    req = obligation(r) in REQUIRING
    rep = yes(r["wiederholbar"])
    star = next((i for i, h in enumerate(hops) if h["star"]), 0)
    level = trie
    for i, h in enumerate(hops):
        k = (h["prop"], h["cls"], h["inv"])
        node = level.get(k) or level.setdefault(k, Hop(*k))
        node.min = max(node.min, 1 if req else 0)
        mx = None if (i == star and rep) else 1
        node.max = None if (node.max is None or mx is None) else max(node.max, mx)
        if i == len(hops) - 1:
            node.row = r
            node.kind = r["wertart"]
        level = node.kids


def path_node(h):
    pi = prop_iri(h.prop)
    if h.inv:
        bn = bnode()
        s.add((bn, SH.inversePath, pi))
        return bn
    return pi


SEVERITY = {"mandatory": SH.Violation, "recommended": SH.Warning}


def annotate(ps, r):
    """Feld-Annotationen: Name, Beschreibung, Verpflichtung (ADR-0010), Reihenfolge, Gruppe."""
    s.add((ps, SH.name, Literal(r["label_de"], lang="de")))
    if r["label_en"]:
        s.add((ps, SH.name, Literal(r["label_en"], lang="en")))
    text = "\n\n".join(t for t in (r["definition_de"], r["verwendungshinweis"]) if t)
    if text:
        s.add((ps, SH.description, Literal(text, lang="de")))
    lv = obligation(r)
    s.add((ps, CFY.obligation, CFY[lv]))
    if lv in SEVERITY:
        s.add((ps, SH.severity, SEVERITY[lv]))
    s.add((ps, SH.order, Literal(order[r["notation"]])))
    g_ = group_of(r)
    if g_ is not None:
        s.add((ps, SH.group, g_))


def describe_leaf(v, ps, h):
    """Wertart am Feldende: Literal-Datentyp, URI, Begriff (Bindung), Text-oder-URI, Verweis. Gibt die Wertregeln und ihre
    Schwere zurueck; sie stehen in einem eigenen Value-Shape (WP-213, `value_shapes`), der Verweis bleibt am Feld-Shape."""
    r = h.row
    binding = BINDINGS.get(r["notation"])
    kind = INPUT.get(r["notation"], {}).get("type")
    rules = []
    if h.cls == "L" and kind == "checkbox":  # Ja / Nein / keine Angabe
        rules.append((SH.datatype, XSD.boolean))
        s.add((ps, DASH.editor, DASH.BooleanSelectEditor))
    elif h.cls == "L":
        rules.append((SH.datatype, DATATYPES.get(h.kind, XSD.string)))
        if h.kind == "Datum":
            s.add((ps, DASH.editor, DASH.DatePickerEditor))
    elif binding:
        b = bnode()
        s.add((ps, CFY.binding, b))
        s.add((b, CFY.scheme, URIRef(binding["scheme"])))
        for root in binding["roots"].split():
            s.add((b, CFY.root, URIRef(root)))
        s.add((b, CFY.select, CFY.leaf if binding["select"] == "leaf" else CFY.any))
        s.add((b, CFY.allowManual, Literal(binding["allow_manual"] == "true")))
        s.add((ps, DASH.editor, DASH.AutoCompleteEditor))
        return [(SH.nodeKind, SH.IRI)], SH.Warning  # Freitext, anderes Vokabular: ein Hinweis (ADR-0021)
    elif h.kind in ("Verweis", "Relation"):
        s.add((v, SH["class"], cls_iri(h.cls)))  # Verweis auf einen eigenen Datensatz
        if (
            h.cls.startswith("kur:") and h.cls[4:] in ROOTS
        ):  # Beziehung zu einer Seite: vorhandenen Datensatz auswaehlen
            s.add((v, SH.node, SHP[h.cls[4:] + "Shape"]))
            s.add((ps, CFY.nesting, CFY.reference))
    elif h.kind == "IRI":
        rules.append((SH.nodeKind, SH.IRI))
        units = UNITS.get(r["feld_klasse"][4:]) if h.prop == "P91" else None
        if kind == "radio":  # Optionen im Profil definiert, Labels de + en
            units = []
            for o in INPUT[r["notation"]]["options"]:
                opt = SHP[r["notation"] + "-" + re.sub(r"[^a-z0-9]+", "-", o.lower()).strip("-")]
                s.add((opt, RDFS.label, Literal(o, lang="de")))
                s.add((opt, RDFS.label, Literal(OPTION_EN[o], lang="en")))
                units.append(opt)
        if units:
            lst = bnode()
            Collection(s, lst, list(units))
            rules.append((SH["in"], lst))
            s.add((ps, DASH.editor, DASH.EnumSelectEditor))
    else:  # Entitaet: IRI oder Name (Export CRM-artig als Knoten P1 -> E41 -> P190)
        rules.append((SH.nodeKind, SH.BlankNodeOrIRI))
    return rules, SH.Violation


def value_shape(parent, h, qualified, rules, severity, own):
    """`[ sh:path P ; sh:severity S ; Regeln ]` neben dem Feld-Shape, wie ShaclProfileWriter._value_shape (WP-213). Ein
    qualifizierter Schritt zaehlt nur die Werte seiner Klasse, die die Regeln brechen; `own`: der eigene Wert in `rdf:value`."""
    vs = bnode()
    s.add((parent, SH.property, vs))
    s.add((vs, SH.path, path_node(h)))
    s.add((vs, SH.severity, severity))
    target = vs
    if qualified:
        q, target = bnode(), bnode()
        s.add((vs, SH.qualifiedValueShape, q))
        s.add((vs, SH.qualifiedMaxCount, Literal(0)))
        s.add((q, SH["class"], cls_iri(h.cls)))
        s.add((q, SH["not"], target))
    if own:
        inner, target = target, bnode()
        s.add((inner, SH.property, target))
        s.add((target, SH.path, RDF.value))
        if not qualified:
            s.add((target, SH.severity, severity))
    for predicate, obj in rules:
        s.add((target, predicate, obj))


def value_shapes(parent, h, qualified, rules, severity):
    """Wertregeln getrennt von Anzahl und Pflicht (WP-213, docs/import-formats.md "Value shape"). Ein Feld mit Teilen
    (h.kids) haelt seinen eigenen Wert in `rdf:value` (Q167); bei URI und Begriff ist die Adresse der Knoten selbst (Q172 b):
    ein Literal in `rdf:value` ist keine Adresse (Violation), Freitext ein Hinweis, ein leerer Knoten ohne Wert fehlt (Pflicht)."""
    requirement = obligation(h.row) if obligation(h.row) in REQUIRING else None
    iri, literal = (
        (SH.nodeKind, SH.IRI) in rules,
        any(p == SH.datatype for p, _ in rules),
    )
    if not h.kids or not (iri or literal):
        if rules:
            value_shape(parent, h, qualified, rules, severity, False)
        return
    if literal:
        value_shape(parent, h, qualified, rules, severity, True)
        if requirement:
            value_shape(
                parent,
                h,
                qualified,
                [(SH.minCount, Literal(1))],
                SEVERITY[requirement],
                True,
            )
        return
    others = [rule for rule in rules if rule != (SH.nodeKind, SH.IRI)]
    if others:
        value_shape(parent, h, qualified, others, severity, False)
    value_shape(parent, h, qualified, [(SH.nodeKind, SH.IRI)], SH.Violation, True)
    term = severity == SH.Warning  # ein Begriffsfeld: Freitext steht als rdfs:label am leeren Knoten (ADR-0021)
    if requirement:
        empty = [(RDF.value, SH.maxCount)] + ([(RDFS.label, SH.maxCount)] if term else [])
        blank_shape(parent, h, qualified, SEVERITY[requirement], empty)
    if term:
        blank_shape(parent, h, qualified, SH.Warning, [(RDFS.label, SH.minCount)])


def blank_shape(parent, h, qualified, severity, counts):
    """Kein Wert von P (der Schrittklasse) darf ein leerer Knoten mit diesen Anzahlen sein (Q172 b, wie
    ShaclProfileWriter._blank_shape): `sh:maxCount 0` = ohne, `sh:minCount 1` = mit dieser Property."""
    vs, q = bnode(), bnode()
    s.add((parent, SH.property, vs))
    s.add((vs, SH.path, path_node(h)))
    s.add((vs, SH.severity, severity))
    s.add((vs, SH.qualifiedValueShape, q))
    s.add((vs, SH.qualifiedMaxCount, Literal(0)))
    if qualified:
        s.add((q, SH["class"], cls_iri(h.cls)))
    s.add((q, SH.nodeKind, SH.BlankNode))
    for path, count in counts:
        inner = bnode()
        s.add((q, SH.property, inner))
        s.add((inner, SH.path, path))
        s.add((inner, count, Literal(0 if count == SH.maxCount else 1)))


def emit(parent, trie):
    """Ein sh:property je Pfadschritt; gleiche Property mit verschiedenen Klassen -> sh:qualifiedValueShape."""
    byprop = defaultdict(list)
    for h in trie.values():
        byprop[(h.prop, h.inv)].append(h)
    for _, hs in sorted(byprop.items()):
        qualified = len(hs) > 1
        for h in sorted(hs, key=lambda x: x.cls):
            ps = bnode()
            s.add((parent, SH.property, ps))
            s.add((ps, SH.path, path_node(h)))
            v = ps
            if qualified:
                v = bnode()
                s.add((ps, SH.qualifiedValueShape, v))
                # SHACL needs at least one qualified count; 0 = optional and repeatable
                if h.min or h.max != 1:
                    s.add((ps, SH.qualifiedMinCount, Literal(h.min)))
                if h.max == 1:
                    s.add((ps, SH.qualifiedMaxCount, Literal(1)))
            else:
                if h.min:
                    s.add((ps, SH.minCount, Literal(1)))
                if h.max == 1:
                    s.add((ps, SH.maxCount, Literal(1)))
            if h.node is not None:  # Abschnitt (eigener Node-Shape, inline) oder Beziehung zu einer Seite
                annotate(ps, h.node)
                target = h.node["kur_klasse"][4:]
                s.add((v, SH["class"], KUR[target]))
                s.add((v, SH.node, SHP[target + "Shape"]))
                if target in ROOTS:
                    s.add(
                        (
                            ps,
                            CFY.nesting,
                            CFY.list if h.node["mode"] == "list" else CFY.reference,
                        )
                    )
            elif h.kids:  # Zwischenschritt (z. B. E52 Time-Span): Klasse + innerer Shape
                s.add((v, SH["class"], cls_iri(h.cls)))
                inner = bnode()
                s.add((v, SH.node, inner))
                emit(inner, h.kids)
                if h.row is not None and h.kind not in (
                    "Verweis",
                    "Relation",
                ):  # ein Feld mit Teilen (Q167, Q172 b)
                    annotate(ps, h.row)
                    value_shapes(parent, h, qualified, *describe_leaf(v, ps, h))
                elif h.row is not None:
                    annotate(ps, h.row)
            else:
                if qualified and h.cls != "L":
                    s.add((v, SH["class"], cls_iri(h.cls)))
                annotate(ps, h.row)
                value_shapes(parent, h, qualified, *describe_leaf(v, ps, h))


# Knoten-Shapes
for name, r in node_rows.items():
    sh_ = SHP[name + "Shape"]
    s.add((sh_, RDF.type, SH.NodeShape))
    s.add((sh_, SH.targetClass, KUR[name]))
    s.add((sh_, SH.name, Literal(r["label_de"], lang="de")))
    if r["label_en"]:
        s.add((sh_, SH.name, Literal(r["label_en"], lang="en")))
    trie = {}
    for ch in children[name]:
        h = parse_hops(ch["pfad_zum_knoten"])[0]
        n = Hop(h["prop"], ch["kur_klasse"], h["inv"])
        n.node = ch
        n.min = 1 if obligation(ch) in REQUIRING else 0
        n.max = None if yes(ch["wiederholbar"]) else 1
        trie[n.prop, n.cls, n.inv] = n
    for lr in (n for n in NODES if n["kur_klasse"] == r["kur_klasse"] and n["mode"] == "list"):
        # Rueckverweis je Elternseite der verknuepften Liste: der umgekehrte Schritt zur Elternseite (WP-142, WP-182 D9)
        h = parse_hops(lr["pfad_zum_knoten"])[0]
        back = Hop(h["prop"], lr["eltern_klasse"], not h["inv"])
        parent_row = node_rows[lr["eltern_klasse"][4:]]
        notation = "+rueckverweis-" + lr["notation"]
        order[notation] = order[lr["notation"]]
        back.row = dict(
            parent_row,
            notation=notation,
            eltern_notation=lr["notation"],
            stufe="optional",
            definition_de="",
            verwendungshinweis="",
        )
        back.kind = "Verweis"
        trie[back.prop, back.cls, back.inv] = back
    for f in fields[name]:
        add_field(trie, f)
    emit(sh_, trie)

s.serialize(OUT_SH, format="turtle")
print(
    "Klassen:",
    sum(1 for _ in o.subjects(RDF.type, OWL.Class)),
    "Properties:",
    sum(1 for _ in o.subjects(RDF.type, OWL.DatatypeProperty))
    + sum(1 for _ in o.subjects(RDF.type, OWL.ObjectProperty)),
    "Shapes:",
    sum(1 for _ in s.subjects(RDF.type, SH.NodeShape)),
    "Felder:",
    sum(1 for _ in s.subjects(CFY.obligation, None)),
    "Bindungen:",
    sum(1 for _ in s.subjects(CFY.binding, None)),
)
