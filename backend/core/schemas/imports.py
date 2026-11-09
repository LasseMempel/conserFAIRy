"""Request/response schemas for file imports (WP-014)."""
from typing import Literal

from ninja import Schema
from pydantic import Field

from core.schemas.projects import Namespace, ProjectOut, Slug, Visibility


class VocabularyImportIn(Schema):
    slug: Slug
    mode: Literal["frozen", "continued"] = Field(description="frozen: read-only as is; continued: own work, keep URIs, keep editing")
    namespace: Namespace | None = Field(None, description="continued: namespace for new concepts (default: detected)")
    visibility: Visibility = "private"
    dry_run: bool = Field(False, description="Only return the import report; nothing is stored")


class ImportOut(Schema):
    project: ProjectOut | None = Field(description="null for a dry run")
    report: dict
