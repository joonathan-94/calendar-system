"""Búsqueda de texto sin distinguir tildes ni mayúsculas, sin extensiones de PostgreSQL."""

from typing import Annotated

from pydantic import StringConstraints
from sqlalchemy import ColumnElement, func
from sqlalchemy.orm import InstrumentedAttribute

NO_CONTROL = r"^[^\x00-\x1f\x7f]*$"
SearchText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=120, pattern=NO_CONTROL)
]

# Sin la extensión `unaccent`: basta con las letras del español y sus vecinas.
ACCENTED = "ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç"
PLAIN = "aaaaeeeeiiiioooouuuunc" * 2


def contains_word(
    text: ColumnElement[str] | InstrumentedAttribute[str] | InstrumentedAttribute[str | None],
    word: str,
) -> ColumnElement[bool]:
    sought = word.translate(str.maketrans(ACCENTED, PLAIN)).lower()
    return func.lower(func.translate(text, ACCENTED, PLAIN)).contains(sought, autoescape=True)
