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


class VocabularyImportIn(_ImportIn):
    mode: Literal["frozen", "continued"] = Field(
        description="frozen: read-only as is; continued: own work, keep URIs, keep editing"
    )
    namespace: Namespace | None = Field(None, description="continued: namespace for new concepts (default: detected)")


class OntologyImportIn(_ImportIn):
    mode: Literal["frozen", "continued", "reused"] = Field(
        description="frozen: read-only as is; continued: own work, keep URIs; reused: new ontology, elements keep their URIs"
    )
    namespace: Namespace | None = Field(
        None,
        description="continued: namespace for new elements (default: detected); reused: own namespace (default: conserFAIRy)",
    )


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
