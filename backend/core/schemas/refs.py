"""References between resources (docs/domain-model.md § Resource data format)."""

from pydantic import BaseModel, ConfigDict, model_serializer, model_validator

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LocalId


class Ref(BaseModel):
    """`{"ref": local_id}` (same project) or `{"uri": absolute URI}` (anything else)."""

    model_config = ConfigDict(extra="forbid")

    ref: LocalId | None = None
    uri: HttpUri | None = None

    @model_validator(mode="after")
    def exactly_one(self):
        if (self.ref is None) == (self.uri is None):
            raise CodedValueError("text.reference", 'a reference needs exactly one of "ref" or "uri"')
        return self

    @model_serializer(mode="wrap")
    def only_the_set_key(self, handler):
        """Serialized as stored: `{"ref": …}` or `{"uri": …}`, never with a null partner."""
        return {k: v for k, v in handler(self).items() if v is not None}
