"""WP-077 (S-12, D1): `clean_text`, the rule behind every SafeText/ShortText field."""
import pytest

from core.schemas.fields import clean_text


@pytest.mark.parametrize("char", ["‪", "‫", "‬", "‭", "‮", "⁦", "⁧", "⁨", "⁩",
                                  "​", "‎", "‏", "⁠", "﻿"])
def test_invisible_format_characters_are_rejected(char):
    with pytest.raises(ValueError, match="invisible characters"):
        clean_text(f"A{char}B")


@pytest.mark.parametrize("text", ["Stra­ße", "Auf‌lage", "a‍b", "Line\nnext\tcol", "Ärger über Ölfarben"])
def test_allowed_text_passes(text):
    assert clean_text(text) == text


def test_control_characters_are_still_rejected():
    with pytest.raises(ValueError, match="control characters"):
        clean_text("bad\x00char")
