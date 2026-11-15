"""Shared test data for vocabularies: a small SKOS file (WP-014), editions of a vocabulary (WP-098), platform concept URIs."""

EX = "https://example.org/voc/"
PREFIXES = """@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix vann: <http://purl.org/vocab/vann/> . @prefix ex: <https://example.org/voc/> .
"""
SCHEME = 'ex:scheme a skos:ConceptScheme ; dcterms:title "Test"@en ; dcterms:license <https://creativecommons.org/licenses/by/4.0/> .\n'
GOOD = (
    SCHEME
    + """
ex:a a skos:Concept ; skos:prefLabel "A"@de ; skos:notation "A-1" ; dcterms:creator "Jane" ; skos:narrower ex:b .
ex:b a skos:Concept ; skos:prefLabel "B"@de, "b"@en ; dcterms:source "Book, p. 1" ; rdfs:seeAlso "a citation", <https://example.org/doc> .
ex:old a skos:Concept ; skos:prefLabel "Alt"@de ; owl:deprecated true ; dcterms:isReplacedBy ex:a ; ex:custom "x" .
"""
)


def ttl(body: str) -> bytes:
    return (PREFIXES + body).encode()


VOC_SCHEME = "https://example.org/voc"


def vocabulary(
    version: str | None, concepts: dict[str, str], deprecated: tuple[str, ...] = (), scheme: str = VOC_SCHEME
) -> bytes:
    stated = f' ; owl:versionInfo "{version}"' if version else ""
    body = "".join(
        f'<{EX}{key}> a skos:Concept ; skos:inScheme <{scheme}> ; skos:prefLabel "{label}"@en'
        + (" ; owl:deprecated true" if key in deprecated else "")
        + " .\n"
        for key, label in concepts.items()
    )
    return (
        "@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .\n"
        "@prefix owl: <http://www.w3.org/2002/07/owl#> .\n"
        f'<{scheme}> a skos:ConceptScheme ; dcterms:title "Voc"@en ; '
        f"dcterms:license <https://creativecommons.org/licenses/by/4.0/>{stated} .\n" + body
    ).encode()


NS = "https://www.w3id.org/conserfairy/"


def concept(notation: str) -> str:
    return f"{NS}thes/{notation}"
