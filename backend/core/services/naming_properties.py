"""Properties that name or identify a thing (ADR-0028 § 2, § 6; WP-137): the form designer marks them, record names (WP-139) and
identifier fields (WP-158) read the same lists. A subproperty of one of them has the same role."""

CRM = "http://www.cidoc-crm.org/cidoc-crm/"
P1_IS_IDENTIFIED_BY = CRM + "P1_is_identified_by"
E41_APPELLATION = CRM + "E41_Appellation"
E42_IDENTIFIER = CRM + "E42_Identifier"

NAME_PROPERTIES = frozenset(
    {
        "http://www.w3.org/2000/01/rdf-schema#label",
        "http://www.w3.org/2004/02/skos/core#prefLabel",
        "http://purl.org/dc/terms/title",
        "https://schema.org/name",
        "http://schema.org/name",
        "http://xmlns.com/foaf/0.1/name",
        CRM + "P102_has_title",
    }
)
IDENTIFIER_PROPERTIES = frozenset({"http://purl.org/dc/terms/identifier"})


class NamingProperties:
    NAME = "name"
    IDENTIFIER = "identifier"

    @classmethod
    def role(cls, lineage: set[str], range_lineage: set[str]) -> str | None:
        """`name`, `identifier` or None for a property whose URI and superproperties are `lineage` and whose range classes and
        their superclasses are `range_lineage`. `P1_is_identified_by` (and its subproperties) names with an `E41_Appellation`
        range and identifies with an `E42_Identifier` range (E42 is an E41, so it wins); without a range it is P1's own, E41."""
        if lineage & IDENTIFIER_PROPERTIES:
            return cls.IDENTIFIER
        if P1_IS_IDENTIFIED_BY in lineage:
            return cls.IDENTIFIER if E42_IDENTIFIER in range_lineage else cls.NAME
        return cls.NAME if lineage & NAME_PROPERTIES else None
