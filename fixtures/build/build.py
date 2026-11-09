#!/usr/bin/env python3
"""build.py  kur-mapping.csv  ->  kur-ontologie.ttl + kur-shapes.ttl

Aufruf:  python3 build.py kur-mapping.csv kur-ontologie.ttl kur-shapes.ttl
Die CSV ist die Quelle. Aenderungen am Mapping (Pfade, Pflicht, Wiederholbarkeit) macht man dort
und erzeugt beide Dateien neu.

Pfad-Syntax in den Spalten pfad_zum_knoten / pfad_im_knoten:
  Hop       :  [^]Property>Klasse[*]      Hops getrennt durch |
  ^         :  inverse Richtung
  *         :  an diesem Hop haengt die Kardinalitaet des Feldes (Pflicht / Wiederholbarkeit)
  Klasse    :  E21, E52 ...  |  sci:S13 (CRMsci)  |  kur:Name  |  L = Literal
  Property  :  P14, P82a ... |  sci:O5            |  kur:name
"""
import csv, sys
from collections import defaultdict
from rdflib import Graph, Namespace, URIRef, Literal, BNode, RDF, RDFS, OWL, XSD
from rdflib.namespace import SKOS, DCTERMS
from rdflib.collection import Collection

SRC, OUT_ONT, OUT_SH = sys.argv[1:4]
KUR = Namespace('https://www.w3id.org/conservation/terms/ontology/')
CRM = Namespace('http://www.cidoc-crm.org/cidoc-crm/')
SCI = Namespace('http://www.cidoc-crm.org/extensions/crmsci/')
SH = Namespace('http://www.w3.org/ns/shacl#')

CRM_NAMES = {}   # kurz -> lokaler Name (Property/Klasse)
def crm_local(code, label_map):
    return label_map[code]

# Klassen- und Property-Lokalnamen (nur die verwendeten)
CLASS_NAMES = {
 'E1': 'E1_CRM_Entity', 'E3': 'E3_Condition_State', 'E7': 'E7_Activity', 'E11': 'E11_Modification', 'E13': 'E13_Attribute_Assignment',
 'E14': 'E14_Condition_Assessment', 'E21': 'E21_Person', 'E22': 'E22_Human-Made_Object', 'E29': 'E29_Design_or_Procedure', 'E30': 'E30_Right',
 'E31': 'E31_Document', 'E33': 'E33_Linguistic_Object', 'E35': 'E35_Title', 'E39': 'E39_Actor', 'E41': 'E41_Appellation', 'E42': 'E42_Identifier',
 'E52': 'E52_Time-Span', 'E53': 'E53_Place', 'E55': 'E55_Type', 'E56': 'E56_Language', 'E57': 'E57_Material', 'E65': 'E65_Creation',
 'E73': 'E73_Information_Object', 'E74': 'E74_Group', 'E8': 'E8_Acquisition', 'E12': 'E12_Production',
 'E5': 'E5_Event', 'E16': 'E16_Measurement', 'E54': 'E54_Dimension', 'E58': 'E58_Measurement_Unit', 'E63': 'E63_Beginning_of_Existence',
}
PROP_NAMES = {
 'P1': 'P1_is_identified_by', 'P2': 'P2_has_type', 'P3': 'P3_has_note', 'P4': 'P4_has_time-span', 'P5': 'P5_consists_of', 'P7': 'P7_took_place_at',
 'P9': 'P9_consists_of', 'P14': 'P14_carried_out_by', 'P16': 'P16_used_specific_object', 'P17': 'P17_was_motivated_by', 'P24': 'P24_transferred_title_of',
 'P32': 'P32_used_general_technique', 'P33': 'P33_used_specific_technique', 'P35': 'P35_has_identified', 'P45': 'P45_consists_of',
 'P55': 'P55_has_current_location', 'P67': 'P67_refers_to', 'P70': 'P70_documents', 'P72': 'P72_has_language', 'P82': 'P82_at_some_time_within',
 'P82a': 'P82a_begin_of_the_begin', 'P82b': 'P82b_end_of_the_end', 'P94': 'P94_has_created', 'P102': 'P102_has_title', 'P104': 'P104_is_subject_to',
 'P10': 'P10_falls_within', 'P12': 'P12_occurred_in_the_presence_of', 'P31': 'P31_has_modified', 'P34': 'P34_concerned', 'P39': 'P39_measured',
 'P40': 'P40_observed_dimension', 'P44': 'P44_has_condition', 'P90': 'P90_has_value', 'P91': 'P91_has_unit', 'P92': 'P92_brought_into_existence',
 'P129': 'P129_is_about', 'P140': 'P140_assigned_attribute_to', 'P183': 'P183_ends_before_the_start_of',
 'P105': 'P105_right_held_by', 'P108': 'P108_has_produced', 'P125': 'P125_used_object_of_type', 'P141': 'P141_assigned', 'P190': 'P190_has_symbolic_content',
}
SCI_CLASS = {'S10': 'S10_Material_Substantial', 'S27': 'S27_Observation', 'S2': 'S2_Sample_Taking', 'S13': 'S13_Sample', 'S11': 'S11_Amount_of_Matter'}
SCI_PROP = {'O5': 'O5_removed', 'O3': 'O3_sampled_from'}
# Inverse Properties tragen im CRM den Namen <Pxx>i_<inverse>; fuer SHACL genuegt sh:inversePath mit dem direkten Property.

def cls_iri(c):
    if c.startswith('kur:'): return KUR[c[4:]]
    if c.startswith('sci:'): return SCI[SCI_CLASS[c[4:]]]
    return CRM[CLASS_NAMES[c]]
def prop_iri(p):
    if p.startswith('kur:'): return KUR[p[4:]]
    if p.startswith('sci:'): return SCI[SCI_PROP[p[4:]]]
    return CRM[PROP_NAMES[p]]

def parse_hops(spec):
    out = []
    for h in [x for x in spec.split('|') if x]:
        star = h.endswith('*'); h = h.rstrip('*')
        p, c = h.split('>')
        inv = p.startswith('^'); p = p.lstrip('^')
        out.append(dict(prop=p, cls=c, inv=inv, star=star))
    return out

rows = list(csv.DictReader(open(SRC, encoding='utf-8')))
yes = lambda v: v.strip().lower() == 'ja'

# =====================================================================
# 1. ONTOLOGIE
# =====================================================================
o = Graph()
for pfx, ns in (('kur', KUR), ('crm', CRM), ('crmsci', SCI), ('owl', OWL), ('rdfs', RDFS), ('skos', SKOS), ('dcterms', DCTERMS), ('xsd', XSD)):
    o.bind(pfx, ns)
ONT = URIRef(str(KUR).rstrip('/'))
o.add((ONT, RDF.type, OWL.Ontology))
o.add((ONT, DCTERMS.title, Literal('Konservierungs- und Restaurierungsontologie (kur) – Entwurf', lang='de')))
o.add((ONT, DCTERMS.title, Literal('Conservation and Restoration Ontology (kur) – draft', lang='en')))
o.add((ONT, RDFS.comment, Literal('Dünne CIDOC-CRM-Anwendungsontologie: kur-Klassen sind Spezialisierungen von CRM/CRMsci-Klassen und dienen als Ziel für SHACL-Shapes und Formulare. Das Vokabular (Restaurierungsthesaurus, AAT usw.) ist bewusst nicht enthalten. Quelle des Mappings: Konservierungs-Metadatenschema (https://www.w3id.org/conservation/terms/metadata).', lang='de')))
o.add((ONT, OWL.versionInfo, Literal('0.1-entwurf')))
o.add((ONT, DCTERMS.license, URIRef('https://creativecommons.org/licenses/by/4.0/')))
o.add((ONT, OWL.imports, URIRef('http://www.cidoc-crm.org/cidoc-crm/')))
o.add((ONT, OWL.imports, URIRef('http://www.cidoc-crm.org/extensions/crmsci/')))

cdef = {}   # kur-Klasse -> row
for r in rows:
    if r['zeilentyp'] in ('Knoten', 'Knoten+Feld') and r['kur_klasse']:
        cdef[r['kur_klasse'][4:]] = r
for name, r in cdef.items():
    c = KUR[name]
    o.add((c, RDF.type, OWL.Class))
    for sup in [s.strip() for s in r['cidoc_klassen'].split(';') if s.strip()]:
        ns, local = sup.split(':')
        if ns == 'crm': o.add((c, RDFS.subClassOf, CRM[CLASS_NAMES[local]]))
        else: o.add((c, RDFS.subClassOf, SCI[SCI_CLASS[local.split('_')[0]]]))
    o.add((c, RDFS.label, Literal(r['label_de'], lang='de')))
    if r['label_en']: o.add((c, RDFS.label, Literal(r['label_en'], lang='en')))
    if r['definition_de']: o.add((c, SKOS.definition, Literal(r['definition_de'], lang='de')))
    if r['schema_uri']: o.add((c, RDFS.seeAlso, URIRef(r['schema_uri'])))
    if r['anmerkung']: o.add((c, RDFS.comment, Literal(r['anmerkung'], lang='de')))
# kur-Properties, die Knoten verbinden (z. B. kur:hatArbeitsaufwand)
for name, r in cdef.items():
    if r['pfad_zum_knoten']:
        h = parse_hops(r['pfad_zum_knoten'])[0]
        if h['prop'].startswith('kur:'):
            p = KUR[h['prop'][4:]]
            o.add((p, RDF.type, OWL.ObjectProperty))
            o.add((p, RDFS.domain, KUR[r['eltern_klasse'][4:]])); o.add((p, RDFS.range, KUR[name]))
            o.add((p, RDFS.label, Literal('hat ' + r['label_de'], lang='de')))
# kur-Properties (Felder mit eigenem Property)
for r in rows:
    if r['kur_property'] and r['zeilentyp'] in ('Feld', 'Knoten+Feld'):
        p = KUR[r['kur_property'][4:]]
        hops = parse_hops(r['pfad_im_knoten'])
        last = hops[-1]
        literal = last['cls'] == 'L'
        o.add((p, RDF.type, OWL.DatatypeProperty if literal else OWL.ObjectProperty))
        if r['cidoc_property_super']:
            o.add((p, RDFS.subPropertyOf, CRM[PROP_NAMES[r['cidoc_property_super'].split(':')[1]]]))
        o.add((p, RDFS.domain, KUR[r['feld_klasse'][4:]]))
        if not literal: o.add((p, RDFS.range, cls_iri(last['cls'])))
        else: o.add((p, RDFS.range, RDFS.Literal))
        o.add((p, RDFS.label, Literal(r['label_de'], lang='de')))
        if r['label_en']: o.add((p, RDFS.label, Literal(r['label_en'], lang='en')))
        if r['definition_de']: o.add((p, SKOS.definition, Literal(r['definition_de'], lang='de')))
        o.add((p, RDFS.seeAlso, URIRef(r['schema_uri'])))
        if r['anmerkung']: o.add((p, RDFS.comment, Literal(r['anmerkung'], lang='de')))
o.serialize(OUT_ONT, format='turtle')

# =====================================================================
# 2. SHACL
# =====================================================================
s = Graph()
for pfx, ns in (('kur', KUR), ('crm', CRM), ('crmsci', SCI), ('sh', SH), ('rdfs', RDFS), ('xsd', XSD)):
    s.bind(pfx, ns)
SHP = Namespace('https://www.w3id.org/conservation/terms/shapes/')
s.bind('kurshape', SHP)

# gemeinsame Shape: Entitaet braucht IRI oder Namen
NE = SHP['NamedEntityShape']
s.add((NE, RDF.type, SH.NodeShape))
s.add((NE, SH.severity, SH.Warning))
s.add((NE, SH.message, Literal('Weder IRI noch Name angegeben (erwartet: IRI oder P1 is identified by → E41 Appellation → P190 has symbolic content).', lang='de')))
a = BNode(); b = BNode(); pn = BNode(); inner = BNode(); pp = BNode()
s.add((a, SH.nodeKind, SH.IRI))
s.add((b, SH.property, pn)); s.add((pn, SH.path, CRM['P1_is_identified_by'])); s.add((pn, SH.minCount, Literal(1)))
s.add((pn, SH.node, inner)); s.add((inner, SH.property, pp)); s.add((pp, SH.path, CRM['P190_has_symbolic_content'])); s.add((pp, SH.minCount, Literal(1)))
lst = BNode(); Collection(s, lst, [a, b]); s.add((NE, SH['or'], lst))

# Knoten-Hops und Felder je Knotenklasse einsammeln
node_rows = {n: r for n, r in cdef.items()}
children = defaultdict(list)   # Elternklasse -> [Knotenzeile]
fields = defaultdict(list)     # Knotenklasse -> [Feldzeile]
for r in rows:
    if r['zeilentyp'] in ('Knoten', 'Knoten+Feld') and r['eltern_klasse']:
        children[r['eltern_klasse'][4:]].append(r)
    if r['zeilentyp'] in ('Feld', 'Knoten+Feld') and r['pfad_im_knoten']:
        fields[r['feld_klasse'][4:]].append(r)

def msg(text): return Literal(text, lang='de')

class Hop:
    def __init__(self, prop, cls, inv):
        self.prop, self.cls, self.inv = prop, cls, inv
        self.min = 0; self.max = 1; self.kids = {}; self.label = ''; self.kind = ''
    def key(self): return (self.prop, self.cls, self.inv)

def add_field(trie, r):
    if '||' in r['pfad_im_knoten']:      # Alternativen: nie verpflichtend, mehrfach erlaubt
        for alt in r['pfad_im_knoten'].split('||'):
            add_field(trie, dict(r, pfad_im_knoten=alt, verpflichtend='nein', wiederholbar='ja'))
        return
    hops = parse_hops(r['pfad_im_knoten'])
    req = yes(r['verpflichtend']); rep = yes(r['wiederholbar'])
    star = next((i for i, h in enumerate(hops) if h['star']), 0)
    level = trie
    for i, h in enumerate(hops):
        k = (h['prop'], h['cls'], h['inv'])
        node = level.get(k)
        if node is None:
            node = Hop(*k); level[k] = node
        node.min = max(node.min, 1 if req else 0)
        mx = None if (i == star and rep) else 1
        node.max = None if (node.max is None or mx is None) else max(node.max, mx)
        if i == len(hops) - 1:
            node.label = r['label_de']; node.kind = r['wertart']
        elif not node.label:
            node.label = r['label_de']
        level = node.kids

def path_node(h):
    pi = prop_iri(h.prop)
    if h.inv:
        bn = BNode(); s.add((bn, SH.inversePath, pi)); return bn
    return pi

def emit_hops(parent, trie, shared):
    """schreibt sh:property-Shapes fuer alle Hops eines Level an 'parent' (Node- oder Blank-Shape)."""
    byprop = defaultdict(list)
    for h in trie.values(): byprop[(h.prop, h.inv)].append(h)
    for (prop, inv), hs in byprop.items():
        qualified = len(hs) > 1
        for h in hs:
            leaf = h.cls == 'L'
            # Haupt-Shape: Typ / Verschachtelung
            if not qualified:
                ps = BNode(); s.add((parent, SH.property, ps)); s.add((ps, SH.path, path_node(h)))
                s.add((ps, SH.severity, SH.Warning))
                s.add((ps, SH.name, Literal(h.label, lang='de')))
                s.add((ps, SH.message, msg(f'Angabe unvollständig oder fehlerhaft: {h.label}')))
                describe_value(ps, h)
                if h.min or h.max is not None:
                    pass
                if h.min:
                    c = BNode(); s.add((parent, SH.property, c)); s.add((c, SH.path, path_node(h))); s.add((c, SH.severity, SH.Warning))
                    s.add((c, SH.minCount, Literal(1))); s.add((c, SH.message, msg(f'Pflichtangabe fehlt: {h.label}')))
                if h.max == 1:
                    c = BNode(); s.add((parent, SH.property, c)); s.add((c, SH.path, path_node(h))); s.add((c, SH.severity, SH.Warning))
                    s.add((c, SH.maxCount, Literal(1))); s.add((c, SH.message, msg(f'Darf höchstens einmal vorkommen: {h.label}')))
            else:
                # qualifizierte Zaehlung: gleiche Property, verschiedene Klassen
                def q(count_prop, n, text):
                    c = BNode(); s.add((parent, SH.property, c)); s.add((c, SH.path, path_node(h))); s.add((c, SH.severity, SH.Warning))
                    v = BNode(); s.add((c, SH.qualifiedValueShape, v)); s.add((v, SH['class'], cls_iri(h.cls)))
                    describe_value(v, h, nested_only=True)
                    s.add((c, count_prop, Literal(n))); s.add((c, SH.message, msg(text)))
                if h.min: q(SH.qualifiedMinCount, 1, f'Pflichtangabe fehlt: {h.label}')
                if h.max == 1: q(SH.qualifiedMaxCount, 1, f'Darf höchstens einmal vorkommen: {h.label}')

def describe_value(shape, h, nested_only=False):
    """Beschreibt den Wert am Ende eines Hops (Klasse, Literal, IRI, NamedEntity, verschachtelte Hops)."""
    if h.cls == 'L':
        s.add((shape, SH.nodeKind, SH.Literal))
        if h.kind == 'Zahl':
            alts = [BNode() for _ in range(3)]
            for b_, dt in zip(alts, (XSD.decimal, XSD.integer, XSD.double)): s.add((b_, SH.datatype, dt))
            l_ = BNode(); Collection(s, l_, alts); s.add((shape, SH['or'], l_))
        return
    if '/' in h.cls:      # Alternativen: eine der Klassen
        alts = [BNode() for _ in h.cls.split('/')]
        for b_, c_ in zip(alts, h.cls.split('/')): s.add((b_, SH['class'], cls_iri(c_)))
        l_ = BNode(); Collection(s, l_, alts); s.add((shape, SH['or'], l_))
        return
    # Externe Vokabular-IRIs (AAT, GND, ORCID ...) sind im Datensatz oft untypisiert: bei nicht-qualifizierten
    # Entitaets-/IRI-Feldern wird daher keine Klasse erzwungen (NamedEntityShape bzw. nodeKind IRI genuegt).
    if not nested_only and (h.kids or h.kind not in ('Entität', 'IRI')):
        s.add((shape, SH['class'], cls_iri(h.cls)))
    if h.kids:
        inner = BNode(); s.add((shape, SH.node, inner)); emit_hops(inner, h.kids, False)
    else:
        if h.kind == 'IRI': s.add((shape, SH.nodeKind, SH.IRI))
        elif h.kind == 'Entität': s.add((shape, SH.node, NE))

# Knoten-Shapes
for name, r in node_rows.items():
    sh = SHP[name + 'Shape']
    s.add((sh, RDF.type, SH.NodeShape)); s.add((sh, SH.targetClass, KUR[name]))
    s.add((sh, SH.severity, SH.Warning)); s.add((sh, SH.name, Literal(r['label_de'], lang='de')))
    if r['wertart'] == 'Entität(Knoten)': s.add((sh, SH.node, NE))
    # Kind-Knoten (ggf. qualifiziert) + Felder in einen gemeinsamen Trie je Property
    trie = {}
    for ch in children[name]:
        hops = parse_hops(ch['pfad_zum_knoten'])
        assert len(hops) == 1
        h = hops[0]; k = (h['prop'], ch['kur_klasse'], h['inv'])
        n = Hop(*k); n.label = ch['label_de']; n.kind = 'Knoten'
        n.min = 1 if yes(ch['verpflichtend']) else 0
        n.max = None if yes(ch['wiederholbar']) else 1
        trie[k] = n
    for f in fields[name]:
        add_field(trie, f)
    # Hops, die nur als Knoten-Hops existieren, haben keine verschachtelten Kinder (eigene Shapes)
    emit_hops(sh, trie, False)

s.serialize(OUT_SH, format='turtle')
print('Klassen:', sum(1 for _ in o.subjects(RDF.type, OWL.Class)), 'Properties:',
      sum(1 for _ in o.subjects(RDF.type, OWL.DatatypeProperty)) + sum(1 for _ in o.subjects(RDF.type, OWL.ObjectProperty)),
      'Shapes:', sum(1 for _ in s.subjects(RDF.type, SH.NodeShape)))
