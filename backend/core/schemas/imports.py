"""Request/response schemas for file imports (WP-014, WP-015)."""

from typing import Literal

from ninja import Schema
from pydantic import Field

from core.schemas.projects import Namespace, ProjectOut, Slug, Visibility, organisation_field


class _ImportIn(Schema):
    slug: Slug
    organisation: Slug | None = organisation_field()
    visibility: Visibility = "private"
    dry_run: bool = Field(False, description="Only return the import report; nothing is stored")


Addresses = Literal["file", "conserfairy"]


def addresses_field():
    return Field(
        None,
        description="continued only (required there): keep the file's addresses, or give own entries conserFAIRy addresses "
        "with the old address kept as a match (WP-219)",
    )


def codes_field():
    return Field(
        None,
        description="addresses=conserfairy only (default `file`): moved entries keep the file's codes (skos:notation) as their "
        "code, or show their conserFAIRy notation (WP-225)",
    )


class VocabularyImportIn(_ImportIn):
    mode: Literal["frozen", "continued"] = Field(
        description="frozen: read-only as is; continued: own work, keep URIs, keep editing"
    )
    namespace: Namespace | None = Field(
        None, description="continued: the file's namespace (default: detected); new concepts go there unless moved"
    )
    addresses: Addresses | None = addresses_field()
    codes: Addresses | None = codes_field()


class OntologyImportIn(_ImportIn):
    mode: Literal["frozen", "continued", "reused"] = Field(
        description="frozen: read-only as is; continued: own work, keep URIs; reused: new ontology, elements keep their URIs"
    )
    namespace: Namespace | None = Field(
        None,
        description="continued: the file's namespace (default: detected), new elements go there unless moved; reused: own "
        "namespace (default: conserFAIRy)",
    )
    addresses: Addresses | None = addresses_field()


class ProfileImportIn(_ImportIn):
    mode: Literal["frozen", "continued"] = Field(
        description="frozen: read-only as is (adapt by deriving); continued: own work, keep editing"
    )


class ImportOut(Schema):
    project: ProjectOut | None = Field(description="null for a dry run")
    report: dict


class EditionImportIn(Schema):
    version: str | None = Field(
        None, max_length=50, description="Version of the edition; required when the file states none"
    )
    dry_run: bool = Field(
        False, description="Only return the report of what is added, changed and removed; nothing is stored"
    )


class EditionOut(Schema):
    report: dict = Field(
        description="Import report plus `edition`: version, added/changed/reactivated/removed (total, samples), unchanged"
    )
