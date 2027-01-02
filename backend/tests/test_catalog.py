"""TC-CAT y horario semanal: calendarios, recursos y disponibilidad (RF-05 a RF-07)."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from app.modules.availability.domain import WeeklyWindow, has_touching_windows
from app.modules.identity.domain import ROLE_PERMISSIONS, Permission, Role
from tests.conftest import AddUser
from tests.test_auth import Api, login

CALENDARS = "/api/v1/calendars"
RESOURCES = "/api/v1/resources"
CALENDAR = {"name": "Consulta", "color": "teal", "block_minutes": 30}
MISSING = uuid.uuid4()
ENDPOINTS = [
    (Permission.CATALOG_READ, "GET", CALENDARS, None),
    (Permission.CATALOG_MANAGE, "POST", CALENDARS, {}),
    (Permission.CATALOG_MANAGE, "PATCH", f"{CALENDARS}/{MISSING}", {}),
    (Permission.CATALOG_MANAGE, "PUT", f"{CALENDARS}/{MISSING}/resources", {"resource_ids": []}),
    (Permission.CATALOG_READ, "GET", f"{CALENDARS}/{MISSING}/fields", None),
    (Permission.CATALOG_MANAGE, "PUT", f"{CALENDARS}/{MISSING}/fields", {"fields": []}),
    (Permission.CATALOG_MANAGE, "GET", "/api/v1/calendar-templates", None),
    (Permission.SLOTS_READ, "GET", f"{CALENDARS}/{MISSING}/next-slots", None),
    (Permission.SLOTS_READ, "GET", f"{CALENDARS}/{MISSING}/slots", None),
    (Permission.BOOKINGS_READ_ALL, "GET", "/api/v1/availability-blocks", None),
    (Permission.AVAILABILITY_MANAGE, "POST", "/api/v1/availability-blocks", {}),
    (Permission.AVAILABILITY_MANAGE, "DELETE", f"/api/v1/availability-blocks/{MISSING}", None),
    (Permission.BOOKINGS_READ_OWN, "GET", "/api/v1/bookings", None),
    (Permission.BOOKINGS_CREATE, "POST", "/api/v1/bookings", {}),
    (Permission.BOOKINGS_READ_OWN, "GET", f"/api/v1/bookings/{MISSING}", None),
    (Permission.BOOKINGS_CHANGE_OWN, "PATCH", f"/api/v1/bookings/{MISSING}", {}),
    (Permission.BOOKINGS_CHANGE_OWN, "POST", f"/api/v1/bookings/{MISSING}/cancel", {}),
    (Permission.BOOKINGS_READ_ALL, "GET", "/api/v1/bookings/affected", None),
    (Permission.BOOKINGS_READ_ALL, "GET", "/api/v1/agenda", None),
    (Permission.DISPLAY_READ, "GET", "/api/v1/display", None),
    (Permission.BOOKINGS_READ_ALL, "GET", "/api/v1/dashboard", None),
    (Permission.REPORTS_READ, "GET", "/api/v1/reports/summary", None),
    (Permission.REPORTS_READ, "GET", "/api/v1/reports/bookings.csv", None),
    (Permission.REPORTS_READ, "GET", "/api/v1/reports/report.xlsx", None),
    (Permission.BOOKINGS_READ_OWN, "GET", f"/api/v1/bookings/{MISSING}/calendar.ics", None),
    *(
        (Permission.BOOKINGS_CLOSE, "POST", f"/api/v1/bookings/{MISSING}/{step}", {})
        for step in ("arrive", "start", "complete", "no-show", "undo-step")
    ),
    (Permission.BOOKINGS_HISTORY, "GET", f"/api/v1/bookings/{MISSING}/events", None),
    (Permission.CATALOG_MANAGE, "POST", f"{CALENDARS}/from-template", {}),
    (Permission.CATALOG_READ, "GET", RESOURCES, None),
    (Permission.CATALOG_MANAGE, "POST", RESOURCES, {}),
    (Permission.CATALOG_MANAGE, "PATCH", f"{RESOURCES}/{MISSING}", {}),
    (Permission.CATALOG_READ, "GET", f"{RESOURCES}/{MISSING}/availability", None),
    (Permission.AVAILABILITY_MANAGE, "PUT", f"{RESOURCES}/{MISSING}/availability", {"windows": []}),
]


def window(weekday: int, start: int, end: int) -> dict[str, int]:
    return {"weekday": weekday, "start_minute": start, "end_minute": end}


def add_resource(client: TestClient, name: str = "Box 1") -> str:
    response = client.post(RESOURCES, json={"name": name})
    assert response.status_code == 201
    return str(response.json()["id"])


@pytest.mark.parametrize("role", list(ROLE_PERMISSIONS))
def test_each_role_reaches_only_its_endpoints(api: Api, add_user: AddUser, role: Role) -> None:
    add_user(role=role)
    client = api()
    for _, method, url, body in ENDPOINTS:
        assert client.request(method, url, json=body).status_code == 401
    client.headers["X-CSRF-Token"] = login(client).json()["csrf_token"]

    for permission, method, url, body in ENDPOINTS:
        status = client.request(method, url, json=body).status_code
        assert (status != 403) is (permission in ROLE_PERMISSIONS[role]), (method, url, status)


def test_writes_require_csrf(admin: TestClient) -> None:
    del admin.headers["X-CSRF-Token"]
    for _, method, url, body in ENDPOINTS:
        if method != "GET":
            assert admin.request(method, url, json=body).json()["code"] == "CSRF_FAILED"


def test_calendar_defaults_and_partial_update(admin: TestClient) -> None:
    created = admin.post(CALENDARS, json=CALENDAR)

    assert created.status_code == 201
    calendar = created.json()
    assert calendar == {
        **CALENDAR,
        "id": calendar["id"],
        "description": None,
        "subject_label": None,
        "slot_step_minutes": 30,
        "buffer_minutes": 0,
        "max_blocks": 1,
        "change_window_minutes": 1440,
        "min_notice_minutes": 0,
        "max_advance_days": 90,
        "allow_no_show": True,
        "day_flow_enabled": True,
        "show_subject_on_display": False,
        "is_active": True,
        "resource_ids": [],
    }
    changes = {
        "description": "Control",
        "subject_label": "Paciente",
        "buffer_minutes": 15,
        "is_active": False,
    }
    updated = admin.patch(f"{CALENDARS}/{calendar['id']}", json=changes)
    assert updated.json() == {**calendar, **changes}
    assert admin.get(CALENDARS).json() == {"items": [updated.json()], "total": 1}


@pytest.mark.parametrize(
    "change",
    [
        {"name": " "},
        {"name": None},
        {"color": "#ff0000"},
        {"block_minutes": 7},
        {"block_minutes": 485},
        {"slot_step_minutes": 0},
        {"buffer_minutes": 245},
        {"max_blocks": 13},
        {"change_window_minutes": -1},
        {"max_advance_days": 731},
        {"resource_ids": []},
    ],
)
def test_invalid_calendar_is_rejected(admin: TestClient, change: dict[str, object]) -> None:
    calendar_id = admin.post(CALENDARS, json=CALENDAR).json()["id"]

    created = admin.post(CALENDARS, json={**CALENDAR, "name": "Otra", **change})
    updated = admin.patch(f"{CALENDARS}/{calendar_id}", json=change)

    assert created.json()["code"] == updated.json()["code"] == "VALIDATION_ERROR"


def test_notice_must_fit_in_the_booking_horizon(admin: TestClient) -> None:
    url = f"{CALENDARS}/{admin.post(CALENDARS, json=CALENDAR).json()['id']}"
    assert admin.patch(url, json={"min_notice_minutes": 2880}).status_code == 200

    response = admin.patch(url, json={"max_advance_days": 2})

    assert (response.status_code, response.json()["code"]) == (422, "CALENDAR_RANGE_INVALID")
    assert admin.get(CALENDARS).json()["items"][0]["max_advance_days"] == 90


def test_names_are_unique_ignoring_case(admin: TestClient) -> None:
    admin.post(CALENDARS, json=CALENDAR)
    add_resource(admin)
    other = add_resource(admin, "Box 2")

    repeated = [
        admin.post(CALENDARS, json={**CALENDAR, "name": "CONSULTA"}),
        admin.post(RESOURCES, json={"name": " box 1 "}),
        admin.patch(f"{RESOURCES}/{other}", json={"name": "BOX 1"}),
    ]

    assert [item.json()["code"] for item in repeated] == ["DUPLICATE_VALUE"] * 3


def test_resource_inherits_or_defines_its_timezone(admin: TestClient) -> None:
    url = f"{RESOURCES}/{add_resource(admin)}"

    assert admin.patch(url, json={"timezone": "Asia/Tokyo"}).json()["timezone"] == "Asia/Tokyo"
    assert admin.patch(url, json={"is_active": False}).json()["timezone"] == "Asia/Tokyo"
    assert admin.patch(url, json={"timezone": None}).json()["timezone"] is None
    assert admin.patch(url, json={"timezone": "Marte/Base"}).json()["code"] == "VALIDATION_ERROR"


def test_a_resource_serves_several_calendars(admin: TestClient, engine: Engine) -> None:
    first, second = add_resource(admin), add_resource(admin, "Box 2")
    urls = [
        f"{CALENDARS}/{admin.post(CALENDARS, json={**CALENDAR, 'name': name}).json()['id']}"
        for name in ("Consulta", "Control")
    ]
    for url in urls:
        body = {"resource_ids": [first, second]}
        assert admin.put(f"{url}/resources", json=body).json()["resource_ids"] == sorted(
            [first, second]
        )

    reduced = admin.put(f"{urls[0]}/resources", json={"resource_ids": [second]}).json()
    assert reduced["resource_ids"] == [second]
    # La asociación se desactiva y se puede recuperar; no se borra.
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM calendar_resources")) == 4
    restored = admin.put(f"{urls[0]}/resources", json={"resource_ids": [first]}).json()
    assert restored["resource_ids"] == [first]
    missing = admin.put(f"{urls[0]}/resources", json={"resource_ids": [str(MISSING)]})
    assert missing.json()["code"] == "NOT_FOUND"


def test_weekly_schedule_is_replaced_as_a_whole(admin: TestClient) -> None:
    url = f"{RESOURCES}/{add_resource(admin)}/availability"
    assert admin.get(url).json() == {"windows": []}
    assert admin.get(RESOURCES).json()["items"][0]["has_schedule"] is False

    split = [window(1, 540, 780), window(1, 840, 1080), window(7, 1200, 1440)]
    assert admin.put(url, json={"windows": split[::-1]}).json() == {"windows": split, "affected": 0}
    # Un tramo nuevo que se superpone con los anteriores reemplaza, no choca.
    longer = [window(1, 540, 1080)]
    assert admin.put(url, json={"windows": longer}).json() == {"windows": longer, "affected": 0}
    assert admin.get(url).json() == {"windows": longer}
    assert admin.get(RESOURCES).json()["items"][0]["has_schedule"] is True
    assert admin.put(url, json={"windows": []}).json() == {"windows": [], "affected": 0}


@pytest.mark.parametrize(
    ("windows", "code"),
    [
        ([window(1, 540, 780), window(1, 720, 900)], "AVAILABILITY_RULE_OVERLAP"),
        ([window(1, 540, 780), window(1, 780, 900)], "AVAILABILITY_RULE_OVERLAP"),
        ([window(1, 540, 540)], "VALIDATION_ERROR"),
        ([window(1, 540, 1441)], "VALIDATION_ERROR"),
        ([window(8, 540, 600)], "VALIDATION_ERROR"),
    ],
    ids=["superpuestos", "contiguos", "vacío", "pasa de medianoche", "día inexistente"],
)
def test_invalid_schedule_keeps_the_previous_one(
    admin: TestClient, windows: list[dict[str, int]], code: str
) -> None:
    url = f"{RESOURCES}/{add_resource(admin)}/availability"
    previous = {"windows": [window(2, 480, 600)]}
    admin.put(url, json=previous)

    assert admin.put(url, json={"windows": windows}).json()["code"] == code
    assert admin.get(url).json() == previous


def test_simultaneous_schedules_do_not_mix(admin: TestClient) -> None:
    url = f"{RESOURCES}/{add_resource(admin)}/availability"
    options = [[window(1, 540 + shift, 780 + shift)] for shift in range(6)]

    with ThreadPoolExecutor(6) as pool:
        codes = list(pool.map(lambda item: admin.put(url, json={"windows": item}), options))

    assert {response.status_code for response in codes} == {200}
    assert admin.get(url).json()["windows"] in options


def test_database_rejects_overlaps_by_itself(admin: TestClient, engine: Engine) -> None:
    resource = add_resource(admin)
    insert = text(
        "INSERT INTO availability_rules (id, resource_id, weekday, start_minute, end_minute)"
        " VALUES (gen_random_uuid(), :resource, 1, :start, :end)"
    )
    with engine.begin() as connection:
        connection.execute(insert, {"resource": resource, "start": 540, "end": 780})
    with pytest.raises(IntegrityError, match="no_overlap"), engine.begin() as connection:
        connection.execute(insert, {"resource": resource, "start": 700, "end": 900})


def test_touching_windows_are_compared_only_within_the_same_day() -> None:
    """DR-13: las pausas son los huecos entre tramos de un mismo día."""
    assert not has_touching_windows([WeeklyWindow(1, 1200, 1440), WeeklyWindow(2, 0, 60)])
    assert not has_touching_windows([WeeklyWindow(1, 600, 700), WeeklyWindow(1, 540, 599)])
    assert has_touching_windows([WeeklyWindow(1, 600, 700), WeeklyWindow(1, 540, 600)])
