"""Bloqueos, cupos y próximo cupo por la API (RF-08, RF-10, RF-26; TC-AVL)."""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from app.modules.catalog.templates import Template, load_templates
from app.modules.identity.domain import Role
from tests.conftest import AddUser, FakeClock
from tests.test_auth import Api, login
from tests.test_catalog import CALENDAR, CALENDARS, RESOURCES, window

BLOCKS = "/api/v1/availability-blocks"
# El reloj de prueba marca el lunes 11 de mayo de 2026, 08:00 en Santiago.
MONDAY = "2026-05-11"
TUESDAY = "2026-05-12"
WORKDAYS = [window(day, 540, 660) for day in range(1, 6)]


def resource(client: TestClient, name: str, **values: object) -> str:
    created = client.post(RESOURCES, json={"name": name, **values}).json()["id"]
    response = client.put(f"{RESOURCES}/{created}/availability", json={"windows": WORKDAYS})
    assert response.status_code == 200
    return str(created)


def calendar(client: TestClient, *resources: str, **values: object) -> str:
    body = {**CALENDAR, "block_minutes": 60, "max_blocks": 2, **values}
    created = client.post(CALENDARS, json=body).json()["id"]
    client.put(f"{CALENDARS}/{created}/resources", json={"resource_ids": resources})
    return str(created)


def block(client: TestClient, resources: list[str] | None, day: str, **values: object) -> object:
    body = {"resource_ids": resources, "starts_on": day, "ends_on": day, **values}
    response = client.post(BLOCKS, json=body)
    assert response.status_code == 201, response.text
    return response.json()["items"]


def slots(client: TestClient, item: str, first: str = MONDAY, **params: object) -> list[str]:
    query = {"from": first, "to": first, **params}
    response = client.get(f"{CALENDARS}/{item}/slots", params=query)
    assert response.status_code == 200, response.text
    return [slot["start_at"] for slot in response.json()["items"]]


def user(api: Api, add_user: AddUser, role: Role) -> TestClient:
    add_user(role=role)
    client = api()
    login(client)
    return client


def test_slots_come_in_the_resource_timezone(admin: TestClient) -> None:
    near = resource(admin, "Box 1")
    far = resource(admin, "Box 2", timezone="Pacific/Easter")
    item = calendar(admin, near, far)

    found = admin.get(f"{CALENDARS}/{item}/slots", params={"from": MONDAY, "to": MONDAY}).json()
    assert found["items"][0] == {
        "resource_id": near,
        "timezone": "America/Santiago",
        "start_at": "2026-05-11T09:00:00-04:00",
        "end_at": "2026-05-11T10:00:00-04:00",
    }
    # Isla de Pascua abre a la misma hora local, dos horas después.
    assert [(slot["resource_id"], slot["start_at"][11:]) for slot in found["items"]] == [
        (near, "09:00:00-04:00"),
        (near, "10:00:00-04:00"),
        (far, "09:00:00-06:00"),
        (far, "10:00:00-06:00"),
    ]
    assert slots(admin, item, resource_id=near, blocks=2) == ["2026-05-11T09:00:00-04:00"]


def test_company_and_resource_blocks(admin: TestClient) -> None:
    docks = [resource(admin, name, location="Bodega Norte") for name in ("Andén 1", "Andén 2")]
    other = resource(admin, "Andén 1", location="Bodega Sur")
    item = calendar(admin, *docks, other)

    created = block(admin, docks, MONDAY, reason=" Inventario ")
    assert [(entry["resource_id"], entry["reason"]) for entry in created] == [  # type: ignore[attr-defined]
        (dock, "Inventario") for dock in sorted(docks)
    ]
    assert len(slots(admin, item)) == 2
    assert len(slots(admin, item, TUESDAY)) == 6

    (closed,) = block(admin, None, TUESDAY, start_minute=540, end_minute=600)  # type: ignore[misc]
    assert slots(admin, item, TUESDAY) == ["2026-05-12T10:00:00-04:00"] * 3
    assert admin.delete(f"{BLOCKS}/{closed['id']}").status_code == 204
    assert admin.delete(f"{BLOCKS}/{closed['id']}").status_code == 404
    assert len(slots(admin, item, TUESDAY)) == 6


def test_blocks_are_listed_by_range(admin: TestClient) -> None:
    for first, last in (("2026-05-01", "2026-05-05"), ("2026-05-05", "2026-05-20")):
        body = {"resource_ids": None, "starts_on": first, "ends_on": last}
        assert admin.post(BLOCKS, json=body).status_code == 201

    def total(**params: str) -> int:
        return int(admin.get(BLOCKS, params=params).json()["total"])

    assert total() == 2
    assert total(**{"from": "2026-05-05"}) == 2
    assert total(**{"from": "2026-05-06"}) == 1
    assert total(to="2026-05-04") == 1


@pytest.mark.parametrize(
    "change",
    [
        {"ends_on": "2026-05-10"},
        {"start_minute": 60},
        {"start_minute": 60, "end_minute": 60},
        {"resource_ids": []},
        {"starts_on": "0001-01-01"},
        {"reason": "x" * 161},
    ],
)
def test_rejects_incoherent_blocks(admin: TestClient, change: dict[str, object]) -> None:
    body = {"resource_ids": None, "starts_on": MONDAY, "ends_on": MONDAY, **change}
    assert admin.post(BLOCKS, json=body).json()["code"] == "VALIDATION_ERROR"


def test_blocking_an_unknown_resource_creates_nothing(admin: TestClient) -> None:
    known = resource(admin, "Box 1")
    body = {"resource_ids": [known, str(uuid.uuid4())], "starts_on": MONDAY, "ends_on": MONDAY}
    assert admin.post(BLOCKS, json=body).json()["code"] == "NOT_FOUND"
    assert admin.get(BLOCKS).json()["total"] == 0


@pytest.mark.parametrize("minutes", [("NULL", "60"), ("60", "NULL"), ("60", "60")])
def test_database_rejects_incoherent_minutes(
    engine: Engine, add_user: AddUser, minutes: tuple[str, str]
) -> None:
    person = add_user().id
    with pytest.raises(IntegrityError), engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO availability_blocks (id, starts_on, ends_on, start_minute,"
                f" end_minute, created_by_user_id) VALUES (gen_random_uuid(), '{MONDAY}',"
                f" '{MONDAY}', {minutes[0]}, {minutes[1]}, :person)"
            ),
            {"person": person},
        )


def test_lead_times_depend_on_the_role(
    admin: TestClient, api: Api, add_user: AddUser, clock: FakeClock
) -> None:
    """DR-38: 09:30 en Santiago, con dos horas de anticipación mínima y un día de plazo."""
    item = calendar(admin, resource(admin, "Box 1"), min_notice_minutes=120, max_advance_days=1)
    requester = user(api, add_user, Role.REQUESTER)
    add_user("olga", Role.OPERATOR)
    operator = api()
    login(operator, username="olga")
    clock.advance(hours=1, minutes=30)

    def hours(client: TestClient, day: str) -> list[str]:
        return [start[11:16] for start in slots(client, item, day)]

    assert hours(requester, MONDAY) == []
    assert hours(operator, MONDAY) == ["09:00"]
    assert hours(admin, MONDAY) == ["09:00", "10:00"]
    for client, expected in ((requester, 0), (operator, 0), (admin, 2)):
        assert len(hours(client, TUESDAY)) == 2
        assert len(hours(client, "2026-05-13")) == expected


def test_next_slots_match_the_listing_and_respect_the_horizon(admin: TestClient) -> None:
    boxes = [resource(admin, name) for name in ("Box 2", "Box 1")]
    item = calendar(admin, *boxes, max_advance_days=3)

    def upcoming(**params: object) -> list[dict[str, str]]:
        response = admin.get(f"{CALENDARS}/{item}/next-slots", params=params)
        items: list[dict[str, str]] = response.json()["items"]
        return items

    found = upcoming()
    assert len(found) == 5
    # A la misma hora, primero por nombre.
    assert [entry["resource_id"] for entry in found[:2]] == [boxes[1], boxes[0]]
    assert [entry["start_at"] for entry in found[:4]] == slots(admin, item)

    assert upcoming(**{"from": TUESDAY})[0]["start_at"].startswith(TUESDAY)
    # Hasta el jueves 14, aunque quien consulta pueda reservar más allá.
    assert len(upcoming(**{"from": "2026-05-14"})) == 4
    assert upcoming(**{"from": "2026-05-15"}) == []


def test_inactive_items_offer_nothing(admin: TestClient) -> None:
    box = resource(admin, "Box 1")
    stranger = resource(admin, "Box 2")
    item = calendar(admin, box)
    url = f"{CALENDARS}/{item}/next-slots"

    assert admin.get(url, params={"resource_id": stranger}).status_code == 404
    admin.patch(f"{RESOURCES}/{box}", json={"is_active": False})
    assert admin.get(url).json() == {"items": []}
    admin.patch(f"{CALENDARS}/{item}", json={"is_active": False})
    assert admin.get(url).status_code == 404


@pytest.mark.parametrize(
    "params",
    [
        {"from": MONDAY, "to": "2026-05-10"},
        {"from": MONDAY, "to": "2026-06-11"},
        {"from": MONDAY, "to": MONDAY, "blocks": 3},
        {"from": MONDAY, "to": MONDAY, "blocks": 0},
        {"from": "9999-12-31", "to": "9999-12-31"},
        {"from": MONDAY},
    ],
)
def test_rejects_invalid_searches(admin: TestClient, params: dict[str, object]) -> None:
    item = calendar(admin, resource(admin, "Box 1"))
    response = admin.get(f"{CALENDARS}/{item}/slots", params=params)
    assert response.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("template", load_templates(), ids=lambda item: item.key)
def test_every_template_can_be_booked(admin: TestClient, template: Template) -> None:
    body = {"template": template.key, "name": "Prueba", "new_resources": template.resources}
    created = admin.post(f"{CALENDARS}/from-template", json=body).json()

    params = {"blocks": template.calendar.max_blocks}
    found = admin.get(f"{CALENDARS}/{created['id']}/next-slots", params=params).json()["items"]
    assert len(found) == 5

    samples = {"text": "Dato", "number": 3, "boolean": True, "date": "2026-05-11"}
    fields = admin.get(f"{CALENDARS}/{created['id']}/fields").json()["fields"]
    booking = {
        "calendar_id": created["id"],
        "resource_id": found[0]["resource_id"],
        "start_at": found[0]["start_at"],
        "blocks": params["blocks"],
        "subject": "Ejemplo",
        "extra_data": {
            field["key"]: field["options"][0]["value"]
            if field["type"] == "select"
            else samples[field["type"]]
            for field in fields
        },
    }
    booked = admin.post("/api/v1/bookings", json=booking)
    assert booked.status_code == 201, booked.text
    assert booked.json()["end_at"] == found[0]["end_at"]
