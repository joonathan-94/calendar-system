"""Flujo del día, cierre, `.ics` y reservas afectadas (TC-FLOW, TC-BOOK, TC-AVL, TC-CONC)."""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from threading import Barrier
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.core.database import build_session_factory
from app.modules.availability.blocks import BlockService
from app.modules.availability.slots import BlockedDays
from app.modules.bookings.application import BookingService, NewBooking
from app.modules.bookings.calendar_file import CalendarEntry, build_ics
from app.modules.bookings.domain import Progress, Step, available_steps
from app.modules.identity.domain import ROLE_PERMISSIONS, Actor, Role
from tests.conftest import AddUser, FakeClock
from tests.test_auth import Api
from tests.test_availability import MONDAY, TUESDAY, calendar, resource, slots
from tests.test_bookings import BOOKINGS, NINE, TEN, book, code, post, race, signed_in
from tests.test_catalog import CALENDARS, RESOURCES, window

BLOCKS = "/api/v1/availability-blocks"
TODAY_NINE = f"{MONDAY}T09:00:00-04:00"


@pytest.fixture
def box(admin: TestClient) -> str:
    return resource(admin, "Box 1", location="Sede Sur")


@pytest.fixture
def item(admin: TestClient, box: str) -> str:
    return calendar(admin, box)


def move_on(client: TestClient, booking: object, step: str) -> dict[str, object]:
    """Registra un paso con la versión vigente y devuelve la reserva."""
    url = f"{BOOKINGS}/{booking}"
    version = client.get(url).json()["version"]
    response = client.post(f"{url}/{step}", json={"version": version})
    assert response.status_code == 200, response.text
    saved: dict[str, object] = response.json()
    return saved


def refused(client: TestClient, booking: object, step: str) -> str:
    url = f"{BOOKINGS}/{booking}"
    return code(client.post(f"{url}/{step}", json={"version": client.get(url).json()["version"]}))


def test_full_day_flow(admin: TestClient, clock: FakeClock, item: str, box: str) -> None:
    """DR-45: llegada, inicio, deshacer y término, con su historial."""
    created = book(admin, item, box, TODAY_NINE)
    key = created["id"]
    assert created["steps"] == ["arrive", "start"]
    assert refused(admin, key, "complete") == "BOOKING_INVALID_TRANSITION"

    clock.advance(minutes=50)
    arrived = move_on(admin, key, "arrive")
    assert arrived["arrived_at"] == f"{MONDAY}T08:50:00-04:00"
    assert arrived["status"] == "confirmed"
    assert arrived["steps"] == ["start", "undo-step"]

    clock.advance(minutes=1)
    started = move_on(admin, key, "start")
    assert started["service_started_at"] == f"{MONDAY}T08:51:00-04:00"
    url = f"{BOOKINGS}/{key}"
    version = started["version"]
    for response in (
        admin.post(f"{url}/cancel", json={"version": version}),
        admin.patch(url, json={"version": version, "start_at": NINE}),
    ):
        assert code(response) == "BOOKING_INVALID_TRANSITION"
    clock.advance(seconds=1)
    # Corregir los datos sí se puede durante la atención.
    edited = admin.patch(url, json={"version": version, "subject": "Sol"})
    assert edited.status_code == 200

    clock.advance(minutes=1)
    undone = move_on(admin, key, "undo-step")
    assert (undone["arrived_at"], undone["service_started_at"]) == (arrived["arrived_at"], None)
    clock.advance(minutes=1)
    move_on(admin, key, "start")
    clock.advance(minutes=1)
    # Si la atención ya comenzó, puede terminar antes de la hora agendada.
    done = move_on(admin, key, "complete")
    assert (done["status"], done["steps"]) == ("completed", [])
    for step in ("undo-step", "no-show", "arrive"):
        assert refused(admin, key, step) == "BOOKING_INVALID_TRANSITION"
    # DR-18: completada, sigue ocupando.
    assert code(post(admin, item, box, TODAY_NINE)) == "BOOKING_TIME_CONFLICT"

    events = admin.get(f"{url}/events").json()["items"]
    assert [entry["event_type"] for entry in events] == [
        *("created", "arrived", "started", "updated", "step_undone", "started", "completed")
    ]
    assert events[1]["previous_values"] == {"arrived_at": None}
    assert events[4]["previous_values"] == {"service_started_at": f"{MONDAY}T12:51:00+00:00"}
    assert events[6]["previous_values"] == {"status": "confirmed"}


def test_starting_without_arrival_marks_both(admin: TestClient, item: str, box: str) -> None:
    key = book(admin, item, box, TODAY_NINE)["id"]
    started = move_on(admin, key, "start")
    assert started["arrived_at"] == started["service_started_at"] is not None
    undone = move_on(admin, key, "undo-step")
    assert (undone["arrived_at"], undone["service_started_at"]) == (None, None)


def test_rescheduling_clears_the_arrival(admin: TestClient, item: str, box: str) -> None:
    key = book(admin, item, box, TODAY_NINE)["id"]
    arrived = move_on(admin, key, "arrive")
    url = f"{BOOKINGS}/{key}"
    changes = {"version": arrived["version"], "start_at": f"{MONDAY}T10:00:00-04:00"}
    assert admin.patch(url, json=changes).json()["arrived_at"] is None
    last = [
        entry
        for entry in admin.get(f"{url}/events").json()["items"]
        if entry["event_type"] == "rescheduled"
    ]
    assert last[0]["previous_values"]["arrived_at"] == "2026-05-11T12:00:00+00:00"


def test_no_show_keeps_the_slot_taken(
    admin: TestClient, clock: FakeClock, item: str, box: str
) -> None:
    key = book(admin, item, box, TODAY_NINE)["id"]
    assert refused(admin, key, "no-show") == "BOOKING_INVALID_TRANSITION"
    clock.advance(hours=1)
    assert move_on(admin, key, "no-show")["status"] == "no_show"
    assert code(post(admin, item, box, TODAY_NINE)) == "BOOKING_TIME_CONFLICT"


def test_only_staff_gets_steps(
    admin: TestClient, api: Api, add_user: AddUser, item: str, box: str
) -> None:
    requester = signed_in(api, add_user, Role.REQUESTER, "rita")
    created = book(requester, item, box, TODAY_NINE)
    assert created["steps"] == []
    response = requester.post(f"{BOOKINGS}/{created['id']}/arrive", json={"version": 1})
    assert code(response) == "FORBIDDEN"
    assert move_on(admin, created["id"], "arrive")["version"] == 2
    stale = admin.post(f"{BOOKINGS}/{created['id']}/start", json={"version": 1})
    assert code(stale) == "BOOKING_VERSION_CONFLICT"


NOON = datetime(2026, 5, 11, 16, tzinfo=UTC)


@pytest.mark.parametrize(
    ("minutes", "changes", "expected"),
    [
        (-60, {}, [Step.ARRIVE, Step.START]),
        (0, {}, [Step.ARRIVE, Step.START, Step.COMPLETE, Step.NO_SHOW]),
        (-60, {"day_flow": False}, []),
        (0, {"day_flow": False}, [Step.COMPLETE, Step.NO_SHOW]),
        (0, {"day_flow": False, "allow_no_show": False}, [Step.COMPLETE]),
        # A las 23:59 todavía es el día de la reserva; a las 00:00, no.
        (719, {}, [Step.ARRIVE, Step.START, Step.COMPLETE, Step.NO_SHOW]),
        (720, {}, [Step.COMPLETE, Step.NO_SHOW]),
        (-721, {}, []),
        (720, {"arrived_at": NOON}, [Step.START, Step.COMPLETE, Step.UNDO]),
        (-5, {"arrived_at": NOON, "service_started_at": NOON}, [Step.COMPLETE, Step.UNDO]),
    ],
)
def test_available_steps(minutes: int, changes: dict[str, object], expected: list[Step]) -> None:
    values: dict[str, object] = {
        "start_at": NOON,
        "arrived_at": None,
        "service_started_at": None,
        "day_flow": True,
        "allow_no_show": True,
        **changes,
    }
    now = NOON + timedelta(minutes=minutes)
    found = available_steps(Progress(**values), now, ZoneInfo("America/Santiago"))  # type: ignore[arg-type]
    assert found == expected


# --- Archivo de calendario ---


def unfolded(content: str) -> list[str]:
    assert content.endswith("\r\n")
    assert "\n" not in content.replace("\r\n", "")
    assert all(len(line.encode()) <= 75 for line in content.split("\r\n"))
    return content.replace("\r\n ", "").split("\r\n")


def test_calendar_file(admin: TestClient, api: Api, add_user: AddUser, item: str, box: str) -> None:
    field = {"label": "Diagnóstico", "type": "text"}
    admin.put(f"{CALENDARS}/{item}/fields", json={"fields": [field]})
    created = book(
        admin, item, box, subject="Luna; control, anual", extra_data={"diagnostico": "Reservado"}
    )
    url = f"{BOOKINGS}/{created['id']}/calendar.ics"

    response = admin.get(url)
    assert response.headers["content-type"] == "text/calendar; charset=utf-8"
    assert unfolded(response.text)[5:13] == [
        f"UID:{created['id']}",
        "SEQUENCE:1",
        "DTSTAMP:20260511T120000Z",
        "DTSTART:20260512T130000Z",
        "DTEND:20260512T140000Z",
        "SUMMARY:Luna\\; control\\, anual · Empresa Ficticia",
        "LOCATION:Box 1 · Sede Sur",
        "STATUS:CONFIRMED",
    ]
    assert "Reservado" not in response.text
    admin.post(f"{BOOKINGS}/{created['id']}/cancel", json={"version": 1})
    assert "STATUS:CANCELLED" in admin.get(url).text
    stranger = signed_in(api, add_user, Role.REQUESTER, "rita")
    assert code(stranger.get(url)) == "NOT_FOUND"


def test_long_lines_are_folded_without_breaking_characters() -> None:
    subject = "Ñandú ñoño 🐦 " * 20
    entry = CalendarEntry(uuid.uuid4(), 1, "Ficticia", subject, "Box", NOON, NOON, cancelled=False)
    assert f"SUMMARY:{subject} · Ficticia" in unfolded(build_ics(entry, NOON))


# --- Reservas afectadas ---


def affected(client: TestClient) -> list[str]:
    response = client.get(f"{BOOKINGS}/affected").json()
    assert response["total"] == len(response["items"])
    return [entry["start_at"] for entry in response["items"]]


def close(client: TestClient, box: str | None, day: str, **values: object) -> int:
    body = {
        "resource_ids": None if box is None else [box],
        "starts_on": day,
        "ends_on": day,
        **values,
    }
    response = client.post(BLOCKS, json=body)
    assert response.status_code == 201, response.text
    return int(response.json()["affected"])


def test_blocks_report_affected_bookings(
    admin: TestClient, clock: FakeClock, item: str, box: str
) -> None:
    """DR-36: se informan, no se cancelan. Solo cuentan las que el cambio dejó fuera."""
    first = book(admin, item, box)
    book(admin, item, box, TEN)
    other = resource(admin, "Box 2")
    assert affected(admin) == []

    assert close(admin, other, TUESDAY) == 0
    # Límite exacto: de 10:00 a 11:00 no toca la de 09:00.
    assert close(admin, box, TUESDAY, start_minute=600, end_minute=660) == 1
    assert affected(admin) == [TEN]
    assert close(admin, None, TUESDAY) == 1
    assert affected(admin) == [NINE, TEN]
    assert admin.get(f"{BOOKINGS}/{first['id']}").json()["status"] == "confirmed"

    # Al resolverla o quitar los bloqueos, deja de aparecer.
    admin.post(f"{BOOKINGS}/{first['id']}/cancel", json={"version": 1})
    assert affected(admin) == [TEN]
    for entry in admin.get(BLOCKS).json()["items"]:
        admin.delete(f"{BLOCKS}/{entry['id']}")
    assert affected(admin) == []


def test_schedule_resource_and_timezone_changes_report_them(
    admin: TestClient, item: str, box: str
) -> None:
    book(admin, item, box)
    week = f"{RESOURCES}/{box}/availability"

    def schedule(start: int, end: int) -> int:
        windows = [window(2, start, end)]
        response = admin.put(week, json={"windows": windows})
        assert response.json()["windows"] == windows
        return int(response.json()["affected"])

    # Cambia la grilla, pero la reserva de 09:00 a 10:00 sigue cabiendo.
    assert schedule(510, 600) == 0
    assert schedule(510, 599) == 1
    assert affected(admin) == [NINE]
    # Ya estaba fuera: otro cambio no la vuelve a informar.
    assert schedule(600, 720) == 0
    assert schedule(540, 600) == 0
    assert affected(admin) == []

    def patch(url: str, **values: object) -> int:
        return int(admin.patch(url, json=values).json()["affected"])

    assert patch(f"{RESOURCES}/{box}", name="Box A") == 0
    assert patch(f"{RESOURCES}/{box}", is_active=False) == 1
    assert affected(admin) == [NINE]
    assert patch(f"{RESOURCES}/{box}", is_active=True) == 0
    assert patch("/api/v1/settings", name="Otra") == 0
    assert patch("/api/v1/settings", timezone="Pacific/Easter") == 1
    # Con zona propia, el recurso deja de depender de la empresa.
    assert patch(f"{RESOURCES}/{box}", timezone="America/Santiago") == 0
    assert affected(admin) == []


def test_past_bookings_are_not_affected(
    admin: TestClient, clock: FakeClock, item: str, box: str
) -> None:
    book(admin, item, box, TODAY_NINE)
    clock.advance(hours=1)
    assert close(admin, box, MONDAY) == 0


# --- Concurrencia ---


def test_two_people_mark_the_same_arrival(
    admin: TestClient, add_user: AddUser, clock: FakeClock, engine: Engine, item: str, box: str
) -> None:
    """TC-CONC 7."""
    key = uuid.UUID(str(book(admin, item, box, TODAY_NINE)["id"]))
    actor = Actor(add_user("olga", Role.OPERATOR).id, ROLE_PERMISSIONS[Role.OPERATOR])
    service = BookingService(build_session_factory(engine), clock)
    barrier = Barrier(2)

    def arrive() -> object:
        barrier.wait()
        return service.register(actor, key, 1, Step.ARRIVE)

    assert race([arrive, arrive]) == ["BOOKING_VERSION_CONFLICT", "ok"]


def test_booking_while_a_block_is_created(
    admin: TestClient, add_user: AddUser, clock: FakeClock, engine: Engine, item: str, box: str
) -> None:
    """TC-CONC 8: la reserva se rechaza o aparece como afectada; nunca queda inadvertida."""
    person = add_user("olga", Role.SUPERVISOR).id
    actor = Actor(person, ROLE_PERMISSIONS[Role.SUPERVISOR])
    sessions = build_session_factory(engine)
    bookings, blocks = BookingService(sessions, clock), BlockService(sessions, clock)
    outcomes = set()
    for week in range(12):
        day = (datetime.fromisoformat(TUESDAY) + timedelta(weeks=week)).date()
        start = datetime.fromisoformat(slots(admin, item, day.isoformat())[0])
        new = NewBooking(uuid.UUID(item), uuid.UUID(box), start, 1, "Luna", {})
        barrier, reported = Barrier(2), list[int]()

        def reserve(new: NewBooking = new, barrier: Barrier = barrier) -> object:
            barrier.wait()
            return bookings.create(actor, new)

        def block(
            days: BlockedDays = BlockedDays(day, day),  # noqa: B008
            barrier: Barrier = barrier,
            reported: list[int] = reported,
        ) -> None:
            barrier.wait()
            reported.append(blocks.create(days, None, None, person)[1])

        actions: list[Callable[[], object]] = [reserve, block]
        outcome = (*race(actions), *reported)
        assert outcome in {("BOOKING_SLOT_UNAVAILABLE", "ok", 0), ("ok", "ok", 1)}
        outcomes.add(outcome)
    assert outcomes
