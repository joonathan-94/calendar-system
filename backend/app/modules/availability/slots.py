"""Motor de cupos (docs/07 §1). Puro: no conoce la base de datos, los roles ni el reloj."""

from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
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
    """Qué se reserva y desde cuándo. `last_day` nulo: sin plazo máximo."""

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


def _wall_time(day: date, minute: int) -> datetime:
    return datetime.combine(day, time()) + timedelta(minutes=minute)


def _start_instant(wall: datetime, timezone: ZoneInfo) -> datetime | None:
    """UTC de una hora local, o None si no existe (DR-08). La repetida es la primera (DR-09)."""
    instant = wall.replace(tzinfo=timezone).astimezone(UTC)
    # zoneinfo no avisa: una hora inexistente no vuelve a sí misma.
    exists = instant.astimezone(timezone).replace(tzinfo=None) == wall
    return instant if exists else None


def _limit_instant(day: date, minute: int, timezone: ZoneInfo) -> datetime:
    """UTC de un límite; si no existe, el primer instante válido posterior (DR-08)."""
    wall = _wall_time(day, minute)
    while (instant := _start_instant(wall, timezone)) is None:
        wall += timedelta(minutes=1)
    return instant


def _day_slots(
    day: date,
    windows: Iterable[WeeklyWindow],
    timezone: ZoneInfo,
    rules: SlotRules,
    blocked: Iterable[BlockedDays],
    busy: Sequence[Interval],
) -> Iterator[Interval]:
    closed: list[Interval] = []
    for item in blocked:
        if not item.starts_on <= day <= item.ends_on:
            continue
        if item.start_minute is None or item.end_minute is None:
            return
        closed.append(
            Interval(
                _limit_instant(day, item.start_minute, timezone),
                _limit_instant(day, item.end_minute, timezone),
            )
        )
    for window in windows:
        window_end = _limit_instant(day, window.end_minute, timezone)
        for minute in range(window.start_minute, window.end_minute, rules.step_minutes):
            start = _start_instant(_wall_time(day, minute), timezone)
            if start is None or not rules.allows(start):
                continue
            slot = Interval(start, start + rules.blocks * rules.block)
            occupied = Interval(slot.start, slot.end + rules.buffer)
            if (
                slot.end <= window_end
                and not any(slot.overlaps(item) for item in closed)
                and not any(occupied.overlaps(item) for item in busy)
            ):
                yield slot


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

    `busy` son las reservas no canceladas del recurso, con su margen (DR-16).
    """
    today = rules.now.astimezone(timezone).date()
    first = max(first, today)
    if rules.max_advance_days is not None:
        last = min(last, today + timedelta(days=rules.max_advance_days))
    week = {
        weekday: sorted(window for window in windows if window.weekday == weekday)
        for weekday in {window.weekday for window in windows}
    }
    for offset in range((last - first).days + 1 if week else 0):
        day = first + timedelta(days=offset)
        yield from _day_slots(day, week.get(day.isoweekday(), ()), timezone, rules, blocked, busy)
