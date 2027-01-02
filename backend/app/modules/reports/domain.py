"""Indicadores de las reservas (RF-29, RF-30). Sin FastAPI ni SQLAlchemy."""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.slots import BlockedDays
from app.modules.bookings.domain import BookingStatus

DAY_MINUTES = 1440
ONE_DAY = timedelta(days=1)


@dataclass
class Tally:
    """Cuántas reservas hubo y cómo terminaron."""

    confirmed: int = 0
    completed: int = 0
    no_show: int = 0
    cancelled: int = 0
    unclosed: int = 0
    """Confirmadas cuya hora ya pasó: nadie registró si se atendieron."""
    booked_minutes: int = 0
    """Tiempo reservado, sin contar las canceladas."""
    waited: int = 0
    wait_minutes: float = 0
    """Suma de las esperas entre la llegada y el inicio de la atención."""

    @property
    def total(self) -> int:
        return self.confirmed + self.completed + self.no_show + self.cancelled

    @property
    def no_show_rate(self) -> float | None:
        """Sobre las ya cerradas: las que siguen confirmadas aún pueden asistir."""
        return _ratio(self.no_show, self.completed + self.no_show)

    @property
    def cancel_rate(self) -> float | None:
        return _ratio(self.cancelled, self.total)

    @property
    def average_wait(self) -> float | None:
        return _ratio(self.wait_minutes, self.waited)

    def add(self, other: "Tally") -> None:
        for name, value in vars(other).items():
            setattr(self, name, getattr(self, name) + value)


def tally_of(
    status: BookingStatus, count: int, minutes: int, unclosed: int, waited: int, wait: float
) -> Tally:
    booked = 0 if status is BookingStatus.CANCELLED else minutes
    tally = Tally(unclosed=unclosed, booked_minutes=booked, waited=waited, wait_minutes=wait)
    setattr(tally, status.value, count)
    return tally


def _ratio(part: float, whole: float) -> float | None:
    return part / whole if whole else None


def occupancy(booked_minutes: int, available_minutes: int | None) -> float | None:
    """Tiempo reservado sobre tiempo de atención (DR-50)."""
    return _ratio(booked_minutes, available_minutes or 0)


def previous_period(first: date, last: date) -> tuple[date, date]:
    """El período inmediatamente anterior, con la misma cantidad de días."""
    length = last - first + ONE_DAY
    return first - length, last - length


def available_minutes(
    windows: Sequence[WeeklyWindow], blocked: Iterable[BlockedDays], first: date, last: date
) -> int:
    """Minutos de atención entre dos fechas inclusive, sin lo bloqueado (DR-50).

    Cuenta en hora local: no descuenta la hora que aparece o desaparece dos veces al año.
    """
    total = sum(
        (window.end_minute - window.start_minute) * _count_weekday(window.weekday, first, last)
        for window in windows
    )
    closed: dict[date, list[tuple[int, int]]] = {}
    for item in blocked:
        hours = (item.start_minute or 0, item.end_minute or DAY_MINUTES)
        start, end = max(item.starts_on, first), min(item.ends_on, last)
        for offset in range((end - start).days + 1):
            closed.setdefault(start + timedelta(days=offset), []).append(hours)
    for day, hours_closed in closed.items():
        for window in windows:
            if window.weekday == day.isoweekday():
                total -= _covered(window, hours_closed)
    return total


def _count_weekday(weekday: int, first: date, last: date) -> int:
    days_until = (weekday - first.isoweekday()) % 7
    return max(0, ((last - first).days - days_until) // 7 + 1)


def _covered(window: WeeklyWindow, closed: Iterable[tuple[int, int]]) -> int:
    """Minutos de la ventana que quedan cerrados; dos bloqueos superpuestos cuentan una vez."""
    covered, reached = 0, window.start_minute
    for start, end in sorted(closed):
        start, end = max(start, reached), min(end, window.end_minute)
        if end > start:
            covered += end - start
            reached = end
    return covered
