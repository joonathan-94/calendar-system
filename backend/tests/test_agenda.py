"""Agenda y búsqueda de reservas (RF-12, RF-18, TC-SEC)."""

import pytest
from fastapi.testclient import TestClient

from app.modules.identity.domain import Role
from tests.conftest import AddUser
from tests.test_auth import Api
from tests.test_availability import MONDAY, TUESDAY, block, calendar, resource
from tests.test_bookings import BOOKINGS, NINE, TEN, book, code, signed_in
from tests.test_catalog import CALENDARS, RESOURCES, window

AGENDA = "/api/v1/agenda"
FIELDS = [
    {"label": "Carga", "type": "select", "options": ["A granel"], "show_in_summary": True},
    {"label": "Patente", "type": "text"},
]


def agenda(client: TestClient, first: str = TUESDAY, **params: str) -> dict[str, list[dict]]:  # type: ignore[type-arg]
    response = client.get(AGENDA, params={"from": first, "to": first, **params})
    assert response.status_code == 200, response.text
    found: dict[str, list[dict]] = response.json()  # type: ignore[type-arg]
    return found


def test_agenda_brings_everything_to_draw_the_day(admin: TestClient) -> None:
    north = resource(admin, "Andén 1", location="Norte")
    south = resource(admin, "Andén 1", location="Sur")
    item = calendar(admin, south, north)
    admin.put(f"{CALENDARS}/{item}/fields", json={"fields": FIELDS})
    created = book(
        admin, item, south, extra_data={"carga": "a_granel", "patente": "AB12"}, subject="Luna"
    )
    gone = book(admin, item, south, TEN)
    admin.post(f"{BOOKINGS}/{gone['id']}/cancel", json={"version": 1})
    block(admin, [north], TUESDAY, reason="Inventario")
    block(admin, [north], "2026-05-20")

    found = agenda(admin)
    assert [entry["id"] for entry in found["resources"]] == [north, south]
    assert found["resources"][0]["timezone"] == "America/Santiago"
    assert window(2, 540, 660) in found["resources"][0]["windows"]
    assert [entry["reason"] for entry in found["blocks"]] == ["Inventario"]
    assert found["bookings"] == [
        {
            "id": created["id"],
            "calendar_id": item,
            "calendar_name": "Consulta",
            "calendar_color": "teal",
            "resource_id": south,
            "subject": "Luna",
            "start_at": NINE,
            "end_at": TEN,
            "status": "confirmed",
            "version": 1,
            "arrived_at": None,
            "service_started_at": None,
            "steps": [],
            "summary": [{"label": "Carga", "type": "select", "value": "A granel"}],
            "affected": False,
        }
    ]
    assert agenda(admin, MONDAY)["bookings"] == []


def test_calendar_filter_keeps_what_others_take(admin: TestClient) -> None:
    """DR-41: un recurso compartido no puede parecer libre."""
    shared, other = resource(admin, "Andén 1"), resource(admin, "Andén 2")
    delivery = calendar(admin, shared, name="Entrega")
    pickup = calendar(admin, shared, other, name="Retiro")
    book(admin, pickup, shared, NINE)
    book(admin, pickup, other, NINE)

    found = agenda(admin, calendar_id=delivery)
    assert [entry["id"] for entry in found["resources"]] == [shared]
    assert [entry["calendar_name"] for entry in found["bookings"]] == ["Retiro"]
    assert len(agenda(admin, calendar_id=pickup)["bookings"]) == 2
    only = agenda(admin, calendar_id=pickup, resource_id=other)
    assert [entry["resource_id"] for entry in only["bookings"]] == [other]
    missing = admin.get(AGENDA, params={"from": MONDAY, "to": MONDAY, "calendar_id": other})
    assert code(missing) == "NOT_FOUND"


def test_inactive_resource_stays_while_it_has_bookings(admin: TestClient) -> None:
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    book(admin, item, box)
    admin.patch(f"{RESOURCES}/{box}", json={"is_active": False})

    for params in ({}, {"calendar_id": item}):
        found = agenda(admin, **params)
        assert [entry["id"] for entry in found["resources"]] == [box]
        assert [entry["affected"] for entry in found["bookings"]] == [True]
    assert agenda(admin, MONDAY)["resources"] == []


def test_each_booking_goes_in_the_local_day_of_its_resource(admin: TestClient) -> None:
    far = resource(admin, "Lejano", timezone="Pacific/Kiritimati")
    item = calendar(admin, far)
    # En Kiritimati ya es miércoles; en la empresa todavía es martes.
    local = "2026-05-13T09:00:00+14:00"
    book(admin, item, far, local)
    assert agenda(admin, TUESDAY)["bookings"] == []
    assert [entry["start_at"] for entry in agenda(admin, "2026-05-13")["bookings"]] == [local]


@pytest.mark.parametrize("last", ["2026-05-10", "2026-05-18"])
def test_agenda_range_is_limited(admin: TestClient, last: str) -> None:
    assert code(admin.get(AGENDA, params={"from": MONDAY, "to": last})) == "VALIDATION_ERROR"


@pytest.mark.parametrize(
    ("text", "total"),
    [
        ("muñoz", 1),
        ("MUNOZ", 1),
        ("angela", 1),
        ("  munoz   ÁNGELA ", 1),
        ("munoz ab12", 1),
        ("munoz pedro", 0),
        ("ab", 1),
        # El nombre de un campo no es un dato, y los comodines se buscan tal cual.
        ("patente", 0),
        ("%", 0),
        ("100_", 0),
        ("100%", 0),
        ("", 2),
    ],
)
def test_search_by_text(admin: TestClient, text: str, total: int) -> None:
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    admin.put(f"{CALENDARS}/{item}/fields", json={"fields": FIELDS})
    book(admin, item, box, subject="Ángela Muñoz", extra_data={"patente": "AB12"})
    book(admin, item, box, TEN, subject="Pedro")
    params = {"from": MONDAY, "to": TUESDAY, "q": text}
    assert admin.get(BOOKINGS, params=params).json()["total"] == total


def test_search_reaches_a_year_but_only_what_is_visible(
    admin: TestClient, api: Api, add_user: AddUser
) -> None:
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    book(admin, item, box, subject="Luna")
    year = {"from": MONDAY, "to": "2027-05-11"}
    assert admin.get(BOOKINGS, params={**year, "q": "luna"}).json()["total"] == 1
    assert code(admin.get(BOOKINGS, params={**year, "q": " "})) == "VALIDATION_ERROR"
    assert code(admin.get(BOOKINGS, params={**year, "to": "2027-05-12", "q": "luna"})) == (
        "VALIDATION_ERROR"
    )
    requester = signed_in(api, add_user, Role.REQUESTER, "rita")
    assert requester.get(BOOKINGS, params={**year, "q": "luna"}).json()["total"] == 0
