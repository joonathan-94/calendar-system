"""Vista de sala: solo lo de hoy, lo pendiente y lo autorizado (RF-17, DR-40, TC-SEC)."""

import pytest
from fastapi.testclient import TestClient

from app.modules.identity.domain import Role
from tests.conftest import AddUser, FakeClock
from tests.test_auth import Api
from tests.test_availability import MONDAY, calendar, resource
from tests.test_bookings import BOOKINGS, NINE, book, signed_in
from tests.test_catalog import CALENDARS, RESOURCES
from tests.test_day_flow import move_on

DISPLAY = "/api/v1/display"
TODAY_NINE, TODAY_TEN = (f"{MONDAY}T{hour}:00:00-04:00" for hour in ("09", "10"))
FIELDS = [
    {"label": "Carga", "type": "select", "options": ["A granel"], "visible_on_display": True},
    {"label": "RUT", "type": "text", "show_in_summary": True},
]


@pytest.fixture
def screen(api: Api, add_user: AddUser) -> TestClient:
    return signed_in(api, add_user, Role.VIEWER, "sala")


def entries(client: TestClient, **params: str) -> list[dict[str, object]]:
    response = client.get(DISPLAY, params=params)
    assert response.status_code == 200, response.text
    found: list[dict[str, object]] = response.json()["entries"]
    return found


def test_viewer_gets_nothing_that_was_not_allowed(admin: TestClient, screen: TestClient) -> None:
    """DR-40: el asunto y los campos se ocultan mientras nadie los marque."""
    box = resource(admin, "Box 1", location="Sede Sur")
    item = calendar(admin, box, name="Consulta reservada")
    admin.put(f"{CALENDARS}/{item}/fields", json={"fields": FIELDS})
    data = {"carga": "a_granel", "rut": "11.111.111-1"}
    created = book(admin, item, box, TODAY_NINE, subject="Luna Ficticia", extra_data=data)

    shown = {
        "id": created["id"],
        "resource_name": "Box 1",
        "resource_location": "Sede Sur",
        "timezone": "America/Santiago",
        "start_at": TODAY_NINE,
        "end_at": TODAY_TEN,
        "progress": None,
        "subject": None,
        "details": [{"label": "Carga", "type": "select", "value": "A granel"}],
    }
    assert entries(screen) == [shown]
    body = screen.get(DISPLAY).json()
    assert body["now"] == f"{MONDAY}T08:00:00-04:00"
    assert body["show_logo"] is True
    assert body["calendars"] == [{"id": item, "name": "Consulta reservada"}]
    assert "11.111" not in screen.get(DISPLAY).text

    admin.patch(f"{CALENDARS}/{item}", json={"show_subject_on_display": True})
    assert entries(screen) == [{**shown, "subject": "Luna Ficticia"}]


def test_viewer_cannot_read_bookings_elsewhere(admin: TestClient, screen: TestClient) -> None:
    box = resource(admin, "Box 1")
    created = book(admin, calendar(admin, box), box, TODAY_NINE)
    day = {"from": MONDAY, "to": MONDAY}
    for path, params in (
        (BOOKINGS, day),
        (f"{BOOKINGS}/{created['id']}", {}),
        (f"{BOOKINGS}/{created['id']}/calendar.ics", {}),
        ("/api/v1/agenda", day),
    ):
        assert screen.get(path, params=params).status_code == 403


def test_shows_only_what_is_pending_today(
    admin: TestClient, screen: TestClient, clock: FakeClock
) -> None:
    first, second = resource(admin, "Box 1"), resource(admin, "Box 2")
    item = calendar(admin, first, second)
    waiting = book(admin, item, first, TODAY_NINE)["id"]
    missing = book(admin, item, second, TODAY_NINE)["id"]
    later = book(admin, item, first, TODAY_TEN)["id"]
    gone = book(admin, item, second, TODAY_TEN)
    book(admin, item, first, NINE)
    admin.post(f"{BOOKINGS}/{gone['id']}/cancel", json={"version": 1})
    assert [entry["id"] for entry in entries(screen)] == [waiting, missing, later]

    move_on(admin, waiting, "arrive")
    clock.advance(hours=1)
    assert len(entries(admin)) == 3
    clock.advance(hours=1)
    # Pasó la hora: sigue quien espera y se retira quien no llegó.
    assert [(entry["id"], entry["progress"]) for entry in entries(screen)] == [
        (waiting, "arrived"),
        (later, None),
    ]
    move_on(admin, waiting, "start")
    assert entries(screen)[0]["progress"] == "in_service"
    move_on(admin, waiting, "complete")
    assert [entry["id"] for entry in entries(screen)] == [later]


def test_filters_by_calendar_and_resource(admin: TestClient, screen: TestClient) -> None:
    first, second = resource(admin, "Box 1"), resource(admin, "Box 2")
    one, other = calendar(admin, first, name="A"), calendar(admin, first, second, name="B")
    mine = book(admin, one, first, TODAY_NINE)["id"]
    theirs = book(admin, other, first, TODAY_TEN)["id"]
    alone = book(admin, other, second, TODAY_TEN)["id"]

    assert [entry["id"] for entry in entries(screen, calendar_id=one)] == [mine]
    assert [entry["id"] for entry in entries(screen, resource_id=first)] == [mine, theirs]
    both = entries(screen, calendar_id=other, resource_id=second)
    assert [entry["id"] for entry in both] == [alone]

    admin.patch(f"{CALENDARS}/{one}", json={"is_active": False})
    admin.patch(f"{RESOURCES}/{second}", json={"is_active": False})
    body = screen.get(DISPLAY).json()
    assert [entry["name"] for entry in body["calendars"]] == ["B"]
    assert [entry["name"] for entry in body["resources"]] == ["Box 1"]


def test_today_is_the_local_day_of_each_resource(
    admin: TestClient, screen: TestClient, clock: FakeClock
) -> None:
    """A las 08:00 del lunes en Santiago ya es martes en Kiritimati."""
    far = resource(admin, "Lejano", timezone="Pacific/Kiritimati")
    item = calendar(admin, far)
    clock.advance(hours=-1)
    tuesday = book(admin, item, far, "2026-05-12T09:00:00+14:00")["id"]
    book(admin, item, far, "2026-05-13T09:00:00+14:00")
    clock.advance(hours=1)
    assert [entry["id"] for entry in entries(screen)] == [tuesday]
