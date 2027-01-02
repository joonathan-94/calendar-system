"""Motor de cupos (docs/07 §1). Puro: no conoce la base de datos, los roles ni el reloj."""

from bisect import bisect_left
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from enum import Enum, auto
from typing import NamedTuple
from zoneinfo import ZoneInfo

from app.modules.availability.domain import WeeklyWindow


class Interval(NamedTuple):
    """Instantes UTC, sin incluir el término (DR-06)."""

    start: datetime
    end: datetime

    def overlaps(self, other: "Interval") -> bool:
        return self.start < other.end and other.start < self.end


class BlockedDays(NamedTuple):
    """Fechas locales, ambas inclusive. Sin minutos, abarca días completos (DR-35)."""

    starts_on: date
    ends_on: date
    start_minute: int | None = None
    end_minute: int | None = None


@dataclass(frozen=True)
class SlotRules:
    """Qué se reserva y desde cuándo. `max_advance_days` nulo: sin plazo máximo."""

    block: timedelta
    blocks: int
    step_minutes: int
    buffer: timedelta
    now: datetime
    min_notice: timedelta = timedelta()
    max_advance_days: int | None = None
    allow_ongoing: bool = False

    def allows(self, start: datetime) -> bool:
        ongoing = start <= self.now < start + self.block
        return (self.allow_ongoing and ongoing) or start >= self.now + self.min_notice

    def last_day(self, timezone: ZoneInfo) -> date | None:
        """Último día local que se puede reservar, inclusive."""
        if self.max_advance_days is None:
            return None
        return self.now.astimezone(timezone).date() + timedelta(days=self.max_advance_days)


class SlotProblem(Enum):
    """Por qué un inicio no es un cupo (docs/07 §2)."""

    UNAVAILABLE = auto()
    OUT_OF_RANGE = auto()
    TAKEN = auto()


def _wall_time(day: date, minute: int) -> datetime:
    return datetime.combine(day, time()) + timedelta(minutes=minute)


def _start_instant(wall: datetime, timezone: ZoneInfo) -> datetime | None:
    """UTC de una hora local, o None si no existe (DR-08). La repetida es la primera (DR-09)."""
    instant = wall.replace(tzinfo=timezone).astimezone(UTC)
    # zoneinfo no avisa: una hora inexistente no vuelve a sí misma.
    exists = instant.astimezone(timezone).replace(tzinfo=None) == wall
    return instant if exists else None


def limit_instant(day: date, minute: int, timezone: ZoneInfo) -> datetime:
    """UTC de un límite; si no existe, el primer instante válido posterior (DR-08)."""
    wall = _wall_time(day, minute)
    while (instant := _start_instant(wall, timezone)) is None:
        wall += timedelta(minutes=1)
    return instant


def _closed_hours(
    day: date, timezone: ZoneInfo, blocked: Iterable[BlockedDays]
) -> list[Interval] | None:
    """Franjas bloqueadas de un día, o None si está bloqueado completo."""
    closed = []
    for item in blocked:
        if not item.starts_on <= day <= item.ends_on:
            continue
        if item.start_minute is None or item.end_minute is None:
            return None
        closed.append(
            Interval(
                limit_instant(day, item.start_minute, timezone),
                limit_instant(day, item.end_minute, timezone),
            )
        )
    return closed


def is_covered(
    booked: Interval,
    windows: Iterable[WeeklyWindow],
    timezone: ZoneInfo,
    blocked: Iterable[BlockedDays],
) -> bool:
    """Si cabe en una ventana y no toca un bloqueo, sin exigir la grilla (DR-36)."""
    day = booked.start.astimezone(timezone).date()
    closed = _closed_hours(day, timezone, blocked)
    if closed is None or any(booked.overlaps(item) for item in closed):
        return False
    return any(
        limit_instant(day, window.start_minute, timezone) <= booked.start
        and booked.end <= limit_instant(day, window.end_minute, timezone)
        for window in windows
        if window.weekday == day.isoweekday()
    )


def _fitting_slots(
    day: date,
    windows: Iterable[WeeklyWindow],
    timezone: ZoneInfo,
    rules: SlotRules,
    blocked: Iterable[BlockedDays],
) -> Iterator[Interval]:
    """Los de la grilla que caben en una ventana y no tocan un bloqueo (DR-15)."""
    closed = _closed_hours(day, timezone, blocked)
    if closed is None:
        return
    for window in windows:
        if window.weekday != day.isoweekday():
            continue
        window_end = limit_instant(day, window.end_minute, timezone)
        for minute in range(window.start_minute, window.end_minute, rules.step_minutes):
            start = _start_instant(_wall_time(day, minute), timezone)
            if start is None:
                continue
            slot = Interval(start, start + rules.blocks * rules.block)
            if slot.end <= window_end and not any(slot.overlaps(item) for item in closed):
                yield slot


def _is_taken(slot: Interval, buffer: timedelta, busy: Sequence[Interval]) -> bool:
    # Las reservas de un recurso no se solapan (DR-16): basta mirar la última que comienza antes.
    position = bisect_left(busy, slot.end + buffer, key=lambda item: item.start)
    return position > 0 and busy[position - 1].end > slot.start


def find_slots(
    windows: Sequence[WeeklyWindow],
    timezone: ZoneInfo,
    rules: SlotRules,
    first: date,
    last: date,
    blocked: Sequence[BlockedDays] = (),
    busy: Sequence[Interval] = (),
) -> Iterator[Interval]:
    """Cupos de un recurso entre dos fechas locales inclusive, en orden y a medida que se piden.

    `busy` son las reservas no canceladas del recurso, con su margen y ordenadas por inicio.
    """
    first = max(first, rules.now.astimezone(timezone).date())
    last = min(last, rules.last_day(timezone) or last)
    ordered = sorted(windows)
    for offset in range((last - first).days + 1 if ordered else 0):
        day = first + timedelta(days=offset)
        for slot in _fitting_slots(day, ordered, timezone, rules, blocked):
            if rules.allows(slot.start) and not _is_taken(slot, rules.buffer, busy):
                yield slot


def slot_problem(
    start: datetime,
    windows: Sequence[WeeklyWindow],
    timezone: ZoneInfo,
    rules: SlotRules,
    blocked: Sequence[BlockedDays] = (),
    busy: Sequence[Interval] = (),
) -> SlotProblem | None:
    """Valida un inicio con las mismas reglas con que se ofrecen los cupos."""
    day = start.astimezone(timezone).date()
    for slot in _fitting_slots(day, sorted(windows), timezone, rules, blocked):
        if slot.start == start:
            last = rules.last_day(timezone)
            if not rules.allows(start) or (last is not None and day > last):
                return SlotProblem.OUT_OF_RANGE
            return SlotProblem.TAKEN if _is_taken(slot, rules.buffer, busy) else None
    return SlotProblem.UNAVAILABLE
