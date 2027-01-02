"""Reservas: crear, cambiar, cancelar e historial (TC-BOOK, TC-FORM, TC-CONC, TC-SEC)."""

import uuid
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from threading import Barrier, BrokenBarrierError, local

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import Engine, event, text
from sqlalchemy.exc import IntegrityError

from app.core.database import SessionFactory, build_engine, build_session_factory
from app.core.errors import AppError
from app.modules.bookings.application import BookingChanges, BookingService, NewBooking
from app.modules.bookings.domain import ExtraData, FormField, InvalidForm, validate_form
from app.modules.catalog.domain import FieldType
from app.modules.identity.domain import ROLE_PERMISSIONS, Actor, Role
from tests.conftest import AddUser, FakeClock
from tests.test_auth import Api, login
from tests.test_availability import MONDAY, TUESDAY, calendar, resource, slots
from tests.test_catalog import CALENDARS

BOOKINGS = "/api/v1/bookings"
NINE = "2026-05-12T09:00:00-04:00"
TEN = "2026-05-12T10:00:00-04:00"


@pytest.fixture
def box(admin: TestClient) -> str:
    return resource(admin, "Box 1")


@pytest.fixture
def item(admin: TestClient, box: str) -> str:
    """Martes de 09:00 a 11:00, bloques de una hora y cambios hasta un día antes."""
    return calendar(admin, box)


def post(client: TestClient, item: str, box: str, start: str = NINE, **values: object) -> Response:
    body = {
        "calendar_id": item,
        "resource_id": box,
        "start_at": start,
        "blocks": 1,
        "subject": "Luna",
        **values,
    }
    return client.post(BOOKINGS, json=body)


def book(client: TestClient, *args: str, **values: object) -> dict[str, object]:
    response = post(client, *args, **values)
    assert response.status_code == 201, response.text
    created: dict[str, object] = response.json()
    return created


def signed_in(api: Api, add_user: AddUser, role: Role, name: str) -> TestClient:
    add_user(name, role)
    client = api()
    login(client, username=name)
    return client


def code(response: Response) -> str:
    return str(response.json()["code"])


def test_create_takes_the_slot(admin: TestClient, item: str, box: str) -> None:
    created = book(admin, item, box, subject=" Luna ")

    assert created == {
        "id": created["id"],
        "calendar_id": item,
        "calendar_name": "Consulta",
        "calendar_color": "teal",
        "subject_label": None,
        "resource_id": box,
        "resource_name": "Box 1",
        "resource_location": None,
        "timezone": "America/Santiago",
        "subject": "Luna",
        "start_at": NINE,
        "end_at": TEN,
        "blocks": 1,
        "status": "confirmed",
        "version": 1,
        "extra_data": {},
        "requested_by": "Ana Ficticia",
        "arrived_at": None,
        "service_started_at": None,
        "steps": [],
        "change_closes_at": "2026-05-11T09:00:00-04:00",
    }
    assert admin.get(f"{BOOKINGS}/{created['id']}").json() == created
    assert slots(admin, item, TUESDAY) == [TEN]
    assert slots(admin, item, TUESDAY, booking_id=created["id"]) == [NINE, TEN]
    # Ya ocupado: 409 y no 422. Una que solo se toca, sí cabe.
    assert code(post(admin, item, box)) == "BOOKING_TIME_CONFLICT"
    assert post(admin, item, box, TEN).status_code == 201


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        ({"start_at": "2026-05-12T09:30:00-04:00"}, "BOOKING_SLOT_UNAVAILABLE"),
        ({"start_at": TEN, "blocks": 2}, "BOOKING_SLOT_UNAVAILABLE"),
        ({"start_at": "2026-05-10T09:00:00-04:00"}, "BOOKING_SLOT_UNAVAILABLE"),
        ({"start_at": "2026-05-08T09:00:00-04:00"}, "BOOKING_OUT_OF_RANGE"),
        ({"blocks": 3}, "VALIDATION_ERROR"),
        ({"start_at": "2026-05-12T09:00:00"}, "VALIDATION_ERROR"),
        ({"start_at": "9999-12-31T00:00:00Z"}, "VALIDATION_ERROR"),
        ({"subject": "  "}, "VALIDATION_ERROR"),
        ({"subject": "a\x00b"}, "VALIDATION_ERROR"),
        ({"subject": "x" * 121}, "VALIDATION_ERROR"),
        ({"resource_id": str(uuid.uuid4())}, "NOT_FOUND"),
        ({"extra_data": {"otro": "x"}}, "EXTRA_DATA_INVALID"),
    ],
)
def test_rejects_invalid_bookings(
    admin: TestClient, item: str, box: str, change: dict[str, object], expected: str
) -> None:
    assert code(post(admin, item, box, **change)) == expected  # type: ignore[arg-type]


def test_shared_resource_and_buffers(admin: TestClient, box: str) -> None:
    """DR-16, DR-41: el recurso manda, sin importar el calendario; el margen también ocupa."""
    plain = calendar(admin, box)
    padded = calendar(admin, box, name="Con margen", buffer_minutes=30)

    book(admin, plain, box, TEN)
    assert code(post(admin, padded, box, NINE)) == "BOOKING_TIME_CONFLICT"
    assert post(admin, plain, box, NINE).status_code == 201

    wednesday = "2026-05-13T09:00:00-04:00"
    book(admin, padded, box, wednesday)
    assert slots(admin, plain, "2026-05-13") == []
    # DR-10: cambiar el margen no altera la reserva existente.
    admin.patch(f"{CALENDARS}/{padded}", json={"buffer_minutes": 0})
    assert slots(admin, plain, "2026-05-13") == []


def test_staff_can_use_the_ongoing_slot(
    admin: TestClient, api: Api, add_user: AddUser, clock: FakeClock, item: str, box: str
) -> None:
    requester = signed_in(api, add_user, Role.REQUESTER, "rita")
    operator = signed_in(api, add_user, Role.OPERATOR, "olga")
    clock.advance(hours=1, minutes=30)
    now = f"{MONDAY}T09:00:00-04:00"

    assert code(post(requester, item, box, now)) == "BOOKING_OUT_OF_RANGE"
    assert post(operator, item, box, now).status_code == 201


def test_reschedule_is_atomic_and_audited(
    admin: TestClient, clock: FakeClock, item: str, box: str
) -> None:
    created = book(admin, item, box)
    clock.advance(seconds=1)
    url = f"{BOOKINGS}/{created['id']}"
    other = book(admin, item, box, "2026-05-13T09:00:00-04:00")

    taken = {"version": 1, "start_at": other["start_at"]}
    assert code(admin.patch(url, json=taken)) == "BOOKING_TIME_CONFLICT"
    assert admin.get(url).json() == created

    # Alargarla sobre su propio horario no es un conflicto.
    moved = admin.patch(url, json={"version": 1, "blocks": 2, "subject": "Sol"}).json()
    assert (moved["start_at"], moved["end_at"]) == (NINE, "2026-05-12T11:00:00-04:00")
    assert (moved["subject"], moved["version"]) == ("Sol", 2)
    assert slots(admin, item, TUESDAY) == []
    assert code(admin.patch(url, json={"version": 1, "blocks": 1})) == "BOOKING_VERSION_CONFLICT"
    # Sin cambios reales no hay evento ni versión nueva.
    assert admin.patch(url, json={"version": 2, "subject": "Sol"}).json() == moved

    first, second = admin.get(f"{url}/events").json()["items"]
    assert (first["event_type"], first["previous_values"]) == ("created", {})
    assert second["event_type"] == "rescheduled"
    assert second["previous_values"] == {
        "start_at": "2026-05-12T13:00:00+00:00",
        "end_at": "2026-05-12T14:00:00+00:00",
        "blocks": 1,
        "resource_id": box,
        "subject": "Luna",
    }


def test_cancel_frees_the_slot_and_is_final(
    admin: TestClient, clock: FakeClock, item: str, box: str
) -> None:
    created = book(admin, item, box)
    clock.advance(seconds=1)
    url = f"{BOOKINGS}/{created['id']}"

    cancelled = admin.post(f"{url}/cancel", json={"version": 1, "reason": " Viaje "}).json()
    assert cancelled == {**created, "status": "cancelled", "version": 2}
    assert post(admin, item, box).status_code == 201
    for response in (
        admin.post(f"{url}/cancel", json={"version": 2}),
        admin.patch(url, json={"version": 2, "subject": "Sol"}),
    ):
        assert code(response) == "BOOKING_INVALID_TRANSITION"
    last = admin.get(f"{url}/events").json()["items"][-1]
    assert (last["event_type"], last["reason"]) == ("cancelled", "Viaje")


@pytest.mark.parametrize(("seconds", "allowed"), [(0, True), (1, False)])
def test_change_window_limit(
    admin: TestClient,
    api: Api,
    add_user: AddUser,
    clock: FakeClock,
    item: str,
    box: str,
    seconds: int,
    allowed: bool,
) -> None:
    """DR-23, DR-24: hasta el lunes a las 09:00 exactas."""
    requester = signed_in(api, add_user, Role.REQUESTER, "rita")
    created = book(requester, item, box)
    url = f"{BOOKINGS}/{created['id']}"
    clock.advance(hours=1, seconds=seconds)

    # Editar los datos no depende del plazo (DR-49).
    assert requester.patch(url, json={"version": 1, "subject": "Sol"}).status_code == 200
    move = requester.patch(url, json={"version": 2, "start_at": TEN})
    assert (move.status_code == 200) is allowed
    if allowed:
        return
    assert code(move) == "BOOKING_CHANGE_WINDOW_CLOSED"
    cancel = {"version": 2}
    clock.advance(seconds=1)
    assert code(requester.post(f"{url}/cancel", json=cancel)) == "BOOKING_CHANGE_WINDOW_CLOSED"
    assert admin.post(f"{url}/cancel", json=cancel).status_code == 200
    events = admin.get(f"{url}/events").json()["items"]
    assert [entry["outside_window"] for entry in events] == [False, False, True]


def test_requesters_only_reach_their_own(
    admin: TestClient, api: Api, add_user: AddUser, item: str, box: str
) -> None:
    """DR-40: una reserva ajena responde igual que una inexistente."""
    rita = signed_in(api, add_user, Role.REQUESTER, "rita")
    raul = signed_in(api, add_user, Role.REQUESTER, "raul")
    created = book(rita, item, box)
    url = f"{BOOKINGS}/{created['id']}"

    for response in (
        raul.get(url),
        raul.patch(url, json={"version": 1, "subject": "X"}),
        raul.post(f"{url}/cancel", json={"version": 1}),
        raul.get(f"{CALENDARS}/{item}/next-slots", params={"booking_id": str(created["id"])}),
    ):
        assert code(response) == "NOT_FOUND"

    def total(client: TestClient, **params: str) -> int:
        query = {"from": MONDAY, "to": TUESDAY, **params}
        return int(client.get(BOOKINGS, params=query).json()["total"])

    assert (total(rita), total(raul), total(admin)) == (1, 0, 1)
    assert total(admin, status="cancelled") == 0
    assert total(admin, to=MONDAY) == 0
    long = admin.get(BOOKINGS, params={"from": MONDAY, "to": "2026-07-12"})
    assert code(long) == "VALIDATION_ERROR"


def test_form_values_survive_later_changes(admin: TestClient, item: str, box: str) -> None:
    """DR-30: retirar un campo o una opción no borra lo ya registrado."""
    url = f"{CALENDARS}/{item}/fields"
    load = {"label": "Carga", "type": "select", "options": ["Granel", "Seca"], "required": True}
    plate = {"label": "Patente", "type": "text"}
    fields = admin.put(url, json={"fields": [load, plate]}).json()["fields"]

    missing = post(admin, item, box)
    assert missing.json()["errors"] == [{"field": "extra_data.carga", "message": "Falta este dato"}]
    created = book(admin, item, box, extra_data={"carga": "granel", "patente": " AB12 "})
    assert created["extra_data"] == {"carga": "granel", "patente": "AB12"}

    kept = {name: value for name, value in fields[0].items() if name != "key"}
    admin.put(url, json={"fields": [{**kept, "options": ["Seca"]}]})
    edited = admin.patch(
        f"{BOOKINGS}/{created['id']}", json={"version": 1, "extra_data": {"carga": "granel"}}
    )
    assert edited.json() == created
    assert code(post(admin, item, box, TEN, extra_data={"carga": "granel"})) == "EXTRA_DATA_INVALID"


@pytest.mark.parametrize(
    ("kind", "valid", "invalid"),
    [
        (FieldType.TEXT, ["x"], [3, "x" * 501, "a\x00"]),
        (FieldType.NUMBER, [3, 2.5, 0], [True, "3", float("nan"), 1e13]),
        (FieldType.BOOLEAN, [True, False], ["true", 1]),
        (FieldType.SELECT, ["a"], ["z", True]),
        (FieldType.DATE, ["2026-05-11"], ["11-05-2026", "20260511", "2026-02-30", 5]),
    ],
)
def test_field_types(kind: FieldType, valid: list[object], invalid: list[object]) -> None:
    fields = [FormField("dato", kind, required=False, is_active=True, options=["a"])]
    for value in valid:
        assert validate_form(fields, {"dato": value}) == {"dato": value}  # type: ignore[dict-item]
    for value in invalid:
        with pytest.raises(InvalidForm):
            validate_form(fields, {"dato": value})  # type: ignore[dict-item]


def test_required_boolean_must_be_true() -> None:
    fields = [FormField("acepta", FieldType.BOOLEAN, required=True, is_active=True)]
    empty: ExtraData = {"acepta": False}
    with pytest.raises(InvalidForm):
        validate_form(fields, empty)


# --- Concurrencia: conexiones reales, detenidas justo antes de escribir (TC-CONC) ---

PEOPLE = 20


@pytest.fixture
def racing(test_database_url: str, engine: Engine) -> Iterator[Callable[[int], SessionFactory]]:
    """Sesiones que esperan a que todas hayan validado antes de su primera escritura."""

    engines: list[Engine] = []

    def build(parties: int) -> SessionFactory:
        pool = build_engine(test_database_url)
        pool.pool._max_overflow = parties  # type: ignore[attr-defined]
        engines.append(pool)
        factory = build_session_factory(pool)
        barrier, seen = Barrier(parties), local()

        @event.listens_for(factory, "before_flush")
        def wait(*_: object) -> None:
            if not getattr(seen, "waited", False):
                seen.waited = True
                # Quien esperaba una fila bloqueada no llega a escribir a la vez.
                with suppress(BrokenBarrierError):
                    barrier.wait(timeout=5)

        return factory

    yield build
    for pool in engines:
        pool.dispose()


def race(actions: list[Callable[[], object]]) -> list[str]:
    def run(action: Callable[[], object]) -> str:
        try:
            action()
        except AppError as error:
            return error.code
        except IntegrityError as error:
            return str(error.orig.diag.constraint_name)  # type: ignore[union-attr]
        return "ok"

    with ThreadPoolExecutor(len(actions)) as pool:
        return sorted(pool.map(run, actions))


LOST = {"bookings_no_overlap", "CONCURRENCY_CONFLICT", "BOOKING_TIME_CONFLICT"}


def _new(item: str, box: str, start: str = NINE, blocks: int = 1) -> NewBooking:
    return NewBooking(
        uuid.UUID(item), uuid.UUID(box), datetime.fromisoformat(start), blocks, "Luna", {}
    )


@pytest.mark.parametrize("scenario", ["same", "partial", "shared", "buffer", "adjacent"])
def test_simultaneous_bookings(
    admin: TestClient,
    add_user: AddUser,
    clock: FakeClock,
    racing: Callable[[int], SessionFactory],
    box: str,
    item: str,
    scenario: str,
) -> None:
    other = calendar(admin, box, name="Otro", buffer_minutes=30)
    requests = {
        "same": [_new(item, box)] * PEOPLE,
        "partial": [_new(item, box, blocks=2), _new(item, box, TEN)],
        "shared": [_new(item, box), _new(other, box)],
        "buffer": [_new(other, box), _new(item, box, TEN)],
        "adjacent": [_new(item, box), _new(item, box, TEN)],
    }[scenario]
    actor = Actor(add_user("olga", Role.OPERATOR).id, ROLE_PERMISSIONS[Role.OPERATOR])
    service = BookingService(racing(len(requests)), clock)

    results = race([lambda data=data: service.create(actor, data) for data in requests])  # type: ignore[misc]

    expected = 2 if scenario == "adjacent" else 1
    assert results.count("ok") == expected, results
    assert set(results) - {"ok"} <= LOST
    query = {"from": TUESDAY, "to": TUESDAY}
    assert admin.get(BOOKINGS, params=query).json()["total"] == expected


def test_two_reschedules_of_the_same_version(
    admin: TestClient,
    add_user: AddUser,
    clock: FakeClock,
    engine: Engine,
    box: str,
    item: str,
) -> None:
    created = uuid.UUID(str(book(admin, item, box)["id"]))
    actor = Actor(add_user("olga", Role.OPERATOR).id, ROLE_PERMISSIONS[Role.OPERATOR])
    service = BookingService(build_session_factory(engine), clock)
    barrier = Barrier(2)

    def move(start: str) -> Callable[[], object]:
        changes = BookingChanges(version=1, start_at=datetime.fromisoformat(start))

        def action() -> object:
            barrier.wait()
            return service.change(actor, created, changes)

        return action

    results = race([move(TEN), move("2026-05-13T09:00:00-04:00")])
    assert results == ["BOOKING_VERSION_CONFLICT", "ok"]


def test_database_forbids_overlaps_by_itself(
    admin: TestClient, engine: Engine, item: str, box: str
) -> None:
    """DR-17: la garantía no depende de la aplicación."""
    book(admin, item, box)
    copy = text(
        "INSERT INTO bookings (id, calendar_id, resource_id, requested_by_user_id, subject,"
        " start_at, end_at, occupied_until, blocks, status, extra_data, version)"
        " SELECT gen_random_uuid(), calendar_id, resource_id, requested_by_user_id, subject,"
        " start_at + :shift, end_at + :shift, occupied_until + :shift, blocks, :status,"
        " extra_data, 1 FROM bookings LIMIT 1"
    )
    for status in ("confirmed", "completed", "no_show"):
        with pytest.raises(IntegrityError), engine.begin() as connection:
            connection.execute(copy, {"shift": timedelta(minutes=59), "status": status})
    with engine.begin() as connection:
        connection.execute(copy, {"shift": timedelta(0), "status": "cancelled"})
        connection.execute(copy, {"shift": timedelta(minutes=60), "status": "confirmed"})


def test_dates_are_stored_in_utc(admin: TestClient, engine: Engine, item: str, box: str) -> None:
    book(admin, item, box)
    with engine.connect() as connection:
        stored = connection.execute(text("SELECT start_at FROM bookings")).scalar_one()
    assert stored == datetime(2026, 5, 12, 13, tzinfo=UTC)
