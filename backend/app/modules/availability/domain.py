"""Horario semanal de un recurso (DR-07, DR-13). Sin FastAPI ni SQLAlchemy."""

from collections.abc import Iterable
from itertools import pairwise
from typing import NamedTuple


class WeeklyWindow(NamedTuple):
    """Tramo de atención en minutos de la hora local. El minuto 1440 es la medianoche final."""

    weekday: int
    start_minute: int
    end_minute: int


def has_touching_windows(windows: Iterable[WeeklyWindow]) -> bool:
    """Dos tramos del mismo día no se superponen ni se tocan: los contiguos son uno solo."""
    return any(
        previous.weekday == following.weekday and following.start_minute <= previous.end_minute
        for previous, following in pairwise(sorted(windows))
    )
