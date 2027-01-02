"""Motor de cupos sin base de datos (TC-AVL, TC-DST; docs/07 §1)."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.slots import BlockedDays, Interval, SlotRules, find_slots

SANTIAGO = ZoneInfo("America/Santiago")
MONDAY = date(2026, 5, 11)
MORNING = [WeeklyWindow(1, 540, 720)]  # lunes de 09:00 a 12:00
SPRING = date(2026, 9, 6)  # domingo: de 00:00 a 01:00 no existe
AUTUMN = date(2026, 4, 4)  # sábado: de 23:00 a 24:00 ocurre dos veces


def rules(block: int = 60, **changes: object) -> SlotRules:
    values: dict[str, object] = {
        "block": timedelta(minutes=block),
        "blocks": 1,
        "step_minutes": block,
        "buffer": timedelta(),
        "now": datetime(2026, 1, 1, tzinfo=UTC),
    }
    return SlotRules(**(values | changes))  # type: ignore[arg-type]


def local(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=SANTIAGO).astimezone(UTC)


def starts(
    windows: list[WeeklyWindow],
    day: date,
    slot_rules: SlotRules,
    blocked: tuple[BlockedDays, ...] = (),
    busy: tuple[Interval, ...] = (),
) -> list[str]:
    found = find_slots(windows, SANTIAGO, slot_rules, day, day, blocked, busy)
    return [slot.start.astimezone(SANTIAGO).strftime("%H:%M") for slot in found]


def test_slots_fill_each_window_and_respect_the_pause() -> None:
    windows = [*MORNING, WeeklyWindow(1, 780, 870), WeeklyWindow(2, 0, 60)]
    assert starts(windows, MONDAY, rules()) == ["09:00", "10:00", "11:00", "13:00"]
    # Dos bloques no pueden saltar la pausa ni pasar del cierre.
    assert starts(windows, MONDAY, rules(blocks=2)) == ["09:00", "10:00"]


def test_step_and_buffer() -> None:
    """El ejemplo de docs/07: paso de 75 con margen de 15."""
    with_buffer = rules(step_minutes=75, buffer=timedelta(minutes=15))
    assert starts(MORNING, MONDAY, with_buffer) == ["09:00", "10:15"]
    # El margen puede pasar del cierre: 11:00 a 12:00 sigue siendo válido.
    assert starts(MORNING, MONDAY, rules(buffer=timedelta(minutes=15)))[-1] == "11:00"


@pytest.mark.parametrize(
    ("minutes", "expected"),
    [
        ((600, 660), ["09:00", "11:00"]),  # los límites exactos no se tocan
        ((659, 660), ["09:00", "11:00"]),
        ((660, 661), ["09:00", "10:00"]),
        ((None, None), []),
    ],
)
def test_blocks_remove_what_they_touch(
    minutes: tuple[int | None, int | None], expected: list[str]
) -> None:
    block = BlockedDays(MONDAY - timedelta(days=3), MONDAY, *minutes)
    assert starts(MORNING, MONDAY, rules(), (block,)) == expected
    assert len(starts(MORNING, MONDAY + timedelta(days=7), rules(), (block,))) == 3


def test_bookings_take_their_buffer_and_the_new_one() -> None:
    booked = Interval(local(MONDAY, 10), local(MONDAY, 11))
    assert starts(MORNING, MONDAY, rules(), busy=(booked,)) == ["09:00", "11:00"]
    # El margen de la reserva nueva tampoco puede pisar la siguiente.
    assert starts(MORNING, MONDAY, rules(buffer=timedelta(minutes=5)), busy=(booked,)) == ["11:00"]


def test_notice_horizon_and_ongoing_slot() -> None:
    now = local(MONDAY, 9, 30)
    assert starts(MORNING, MONDAY, rules(now=now)) == ["10:00", "11:00"]
    hour = timedelta(hours=1)
    assert starts(MORNING, MONDAY, rules(now=now, min_notice=hour)) == ["11:00"]
    staff = rules(now=now, min_notice=hour, allow_ongoing=True)
    assert starts(MORNING, MONDAY, staff) == ["09:00", "11:00"]
    # Con bloques de una hora, a las 10:00 terminó el primero.
    ended = rules(now=local(MONDAY, 10), blocks=2, allow_ongoing=True)
    assert starts(MORNING, MONDAY, ended) == ["10:00"]

    week = timedelta(days=7)
    assert len(starts(MORNING, MONDAY + week, rules(now=now, max_advance_days=7))) == 3
    assert starts(MORNING, MONDAY + week, rules(now=now, max_advance_days=6)) == []


def test_tzdata_has_the_reference_transitions() -> None:
    offsets = [
        datetime(2026, month, day, 12, tzinfo=SANTIAGO).utcoffset()
        for month, day in ((4, 4), (4, 5), (9, 5), (9, 6))
    ]
    assert offsets == [timedelta(hours=hours) for hours in (-3, -4, -4, -3)]


def test_spring_forward_skips_missing_hours() -> None:
    early = [WeeklyWindow(7, 0, 180)]
    assert starts(early, SPRING, rules(30)) == ["01:00", "01:30", "02:00", "02:30"]
    # La grilla sigue contando desde las 00:00.
    assert starts(early, SPRING, rules(30, step_minutes=45)) == ["01:30", "02:15"]
    # Un tramo que termina en una hora inexistente se cierra al llegar a ella.
    assert starts([WeeklyWindow(7, 0, 30)], SPRING, rules(30)) == []
    blocked = BlockedDays(SPRING, SPRING, 30, 90)
    assert starts(early, SPRING, rules(30), (blocked,)) == ["01:30", "02:00", "02:30"]


def test_autumn_offers_each_wall_time_once_with_real_duration() -> None:
    late = [WeeklyWindow(6, 1320, 1440)]
    found = list(find_slots(late, SANTIAGO, rules(blocks=2), AUTUMN, AUTUMN))

    assert [slot.start for slot in found] == [
        datetime(2026, 4, 5, 1, tzinfo=UTC),
        datetime(2026, 4, 5, 2, tzinfo=UTC),
    ]
    assert {slot.end - slot.start for slot in found} == {timedelta(hours=2)}
    assert found[-1].end == datetime(2026, 4, 5, 4, tzinfo=UTC)
