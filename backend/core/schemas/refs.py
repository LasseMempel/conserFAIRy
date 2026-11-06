"""References between resources (docs/domain-model.md § Resource data format)."""
from pydantic import BaseModel, ConfigDict, model_validator

from core.schemas.fields import HttpUri, LocalId


class Ref(BaseModel):
    """`{"ref": local_id}` (same project) or `{"uri": absolute URI}` (anything else)."""

    model_config = ConfigDict(extra="forbid")

    ref: LocalId | None = None
    uri: HttpUri | None = None

    @model_validator(mode="after")
    def exactly_one(self):
        if (self.ref is None) == (self.uri is None):
            raise ValueError('a reference needs exactly one of "ref" or "uri"')
        return self
