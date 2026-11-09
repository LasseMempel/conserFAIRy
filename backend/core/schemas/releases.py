"""Request/response schemas for releases (WP-013)."""
import re
from datetime import datetime
from typing import Annotated

from ninja import Schema
from pydantic import Field

# Q25: 1-50 characters, letters/digits/./-, starting with a letter or digit (also safe in URL paths and file names).
VERSION_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9.-]{0,49}")
Version = Annotated[str, Field(pattern=rf"^{VERSION_PATTERN.pattern}$", examples=["1", "2.1", "2026-11"])]


class ReleaseIn(Schema):
    version: Version


class ReleaseOut(Schema):
    version: str
    created_at: datetime
    created_by: str | None = Field(description="Display name of the creator")
