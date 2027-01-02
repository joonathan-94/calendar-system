"""Calendarios y recursos (docs/02 §3.3). Sin FastAPI ni SQLAlchemy."""

import re
import unicodedata
from collections.abc import Collection, Iterable
from enum import StrEnum

MINUTES_PER_DAY = 1440
# Tope práctico: un año.
MAX_LEAD_MINUTES = 365 * MINUTES_PER_DAY


class CalendarColor(StrEnum):
    """Paleta cerrada; el tono de cada tema lo define el frontend."""

    BLUE = "blue"
    TEAL = "teal"
    GREEN = "green"
    AMBER = "amber"
    RED = "red"
    PINK = "pink"
    PURPLE = "purple"
    GRAY = "gray"


def leaves_bookable_time(min_notice_minutes: int, max_advance_days: int) -> bool:
    """La anticipación mínima debe caber en el horizonte, o nunca habría cupos."""
    return min_notice_minutes < max_advance_days * MINUTES_PER_DAY


MAX_ACTIVE_FIELDS = 10


class FieldType(StrEnum):
    TEXT = "text"
    NUMBER = "number"
    SELECT = "select"
    BOOLEAN = "boolean"
    DATE = "date"


def has_repeated(labels: Iterable[str]) -> bool:
    """Compara sin distinguir mayúsculas."""
    names = [label.casefold() for label in labels]
    return len(names) != len(set(names))


def make_key(label: str, taken: Collection[str]) -> str:
    """Clave estable a partir del texto visible: `Guía de despacho` -> `guia_de_despacho`."""
    ascii_label = unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode()
    base = re.sub(r"[^a-z0-9]+", "_", ascii_label.lower()).strip("_")
    if not base[:1].isalpha():
        base = f"campo_{base}"
    base = base[:36].strip("_")
    key, number = base, 2
    while key in taken:
        key, number = f"{base}_{number}", number + 1
    return key
