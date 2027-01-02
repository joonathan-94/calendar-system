"""Calendarios y recursos (docs/02 §3.3). Sin FastAPI ni SQLAlchemy."""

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
