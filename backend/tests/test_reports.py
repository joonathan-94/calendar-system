"""Panel de inicio, reportes y exportación (RF-29, RF-30, TC-REP)."""

import csv
import io
import logging
import re
import uuid
import zipfile
from collections.abc import Callable
from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from app.core.database import build_session_factory
from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.slots import BlockedDays
from app.modules.bookings.infrastructure import Booking
from app.modules.identity.infrastructure import User
from app.modules.reports.domain import available_minutes, previous_period
from tests.conftest import FakeClock
from tests.test_availability import MONDAY, TUESDAY, block, calendar, resource
from tests.test_bookings import NINE, TEN, book, code
from tests.test_catalog import CALENDARS, RESOURCES

SUMMARY = "/api/v1/reports/summary"
CSV = "/api/v1/reports/bookings.csv"
XLSX = "/api/v1/reports/report.xlsx"
DASHBOARD = "/api/v1/dashboard"
LAST_WEEK = {"from": "2026-05-04", "to": "2026-05-10"}
Add = Callable[..., None]


@pytest.fixture
def add(admin: TestClient, engine: Engine) -> Add:
    """Agrega una reserva tal como quedó, sin pasar por las reglas para crearla."""

    def insert(
        item: str, box: str, start: str, status: str = "completed", **values: object
    ) -> None:
        begins = datetime.fromisoformat(start)
        ends = begins + timedelta(hours=1)
        with build_session_factory(engine).begin() as db:
            fields: dict[str, object] = {
                "calendar_id": uuid.UUID(item),
                "resource_id": uuid.UUID(box),
                "requested_by_user_id": db.scalars(select(User.id)).first(),
                "subject": "Luna",
                "start_at": begins,
                "end_at": ends,
                "occupied_until": ends,
                "blocks": 1,
                "status": status,
                "extra_data": {},
                "version": 1,
            }
            db.add(Booking(**(fields | values)))

    return insert


def report(client: TestClient, **params: str) -> dict:  # type: ignore[type-arg]
    response = client.get(SUMMARY, params={**LAST_WEEK, **params})
    assert response.status_code == 200, response.text
    found: dict = response.json()  # type: ignore[type-arg]
    return found


def at(day: str, hour: int = 9, offset: str = "-04:00") -> str:
    return f"2026-05-{day}T{hour:02}:00:00{offset}"


@pytest.mark.parametrize(
    ("blocked", "expected"),
    [
        ([], 1200),
        ([BlockedDays(date(2026, 5, 13), date(2026, 5, 13))], 960),
        # Solo resta lo que cae dentro del horario.
        ([BlockedDays(date(2026, 5, 11), date(2026, 5, 11), 0, 600)], 1140),
        # Dos bloqueos superpuestos no restan dos veces.
        (
            [
                BlockedDays(date(2026, 5, 11), date(2026, 5, 11), 540, 660),
                BlockedDays(date(2026, 5, 11), date(2026, 5, 11), 600, 720),
            ],
            1020,
        ),
        ([BlockedDays(date(2026, 1, 1), date(2026, 12, 31))], 0),
        ([BlockedDays(date(2026, 5, 1), date(2026, 5, 2))], 1200),
    ],
)
def test_available_minutes(blocked: list[BlockedDays], expected: int) -> None:
    """Lunes de 9 a 13 y de 14 a 18; miércoles de 9 a 13, entre dos lunes."""
    windows = [WeeklyWindow(1, 540, 780), WeeklyWindow(1, 840, 1080), WeeklyWindow(3, 540, 780)]
    assert available_minutes(windows, blocked, date(2026, 5, 11), date(2026, 5, 18)) == expected


def test_previous_period_has_the_same_length() -> None:
    assert previous_period(date(2026, 3, 1), date(2026, 3, 31)) == (
        date(2026, 1, 29),
        date(2026, 2, 28),
    )


def test_summary_counts_rates_and_occupancy(admin: TestClient, add: Add) -> None:
    """Cada recurso atiende de lunes a viernes de 9 a 11: 10 horas a la semana."""
    north, south = resource(admin, "Andén 1", location="Norte"), resource(admin, "Andén 2")
    delivery, pickup = calendar(admin, north), calendar(admin, north, south, name="Retiro")
    arrived = {"arrived_at": datetime.fromisoformat(at("05"))}
    add(delivery, north, at("05"), **arrived, service_started_at=arrived["arrived_at"])
    add(
        delivery,
        north,
        at("06"),
        arrived_at=datetime.fromisoformat(at("06")),
        service_started_at=datetime.fromisoformat(at("06")) + timedelta(minutes=30),
    )
    add(pickup, north, at("07"), "no_show")
    add(pickup, south, at("07", 10), "cancelled")
    add(pickup, south, at("08"), "confirmed")
    add(pickup, south, "2026-04-28T09:00:00-04:00", "cancelled")
    block(admin, [south], "2026-05-06")

    found = report(admin)
    totals = found["current"]["totals"]
    assert {key: totals[key] for key in ("total", "confirmed", "completed", "no_show")} == {
        "total": 5,
        "confirmed": 1,
        "completed": 2,
        "no_show": 1,
    }
    assert totals["unclosed"] == 1
    assert totals["no_show_rate"] == pytest.approx(1 / 3)
    assert totals["cancel_rate"] == pytest.approx(1 / 5)
    assert totals["average_wait"] == pytest.approx(15)
    # Una cancelada no ocupa; una inasistencia sí: 4 horas de 18.
    assert found["current"]["occupancy"] == pytest.approx(4 / 18)
    assert [
        (x["name"], x["booked_minutes"], x["available_minutes"]) for x in found["resources"]
    ] == [
        ("Andén 1", 180, 600),
        ("Andén 2", 60, 480),
    ]
    assert [(x["name"], x["total"]) for x in found["calendars"]] == [("Retiro", 3), ("Consulta", 2)]
    assert [(x["day"], x["total"]) for x in found["days"]] == [
        ("2026-05-05", 1),
        ("2026-05-06", 1),
        ("2026-05-07", 2),
        ("2026-05-08", 1),
    ]
    assert {(x["weekday"], x["hour"], x["total"]) for x in found["hours"]} == {
        (2, 9, 1),
        (3, 9, 1),
        (4, 9, 1),
        (5, 9, 1),
    }
    previous = found["previous"]
    assert (previous["first"], previous["last"]) == ("2026-04-27", "2026-05-03")
    assert previous["totals"]["cancel_rate"] == 1
    assert previous["totals"]["no_show_rate"] is None

    only = report(admin, calendar_id=pickup, resource_id=south)
    assert only["current"]["totals"]["total"] == 2
    assert [x["name"] for x in only["resources"]] == ["Andén 2"]


def test_dates_follow_the_company_and_hours_the_resource(admin: TestClient, add: Add) -> None:
    far = resource(admin, "Lejano", timezone="Pacific/Kiritimati")
    item = calendar(admin, far)
    # Jueves a las 9 en Kiritimati: todavía es miércoles en la empresa.
    add(item, far, at("07", 9, "+14:00"))

    found = report(admin)
    assert [x["day"] for x in found["days"]] == ["2026-05-06"]
    assert [(x["weekday"], x["hour"]) for x in found["hours"]] == [(4, 9)]


def test_inactive_resource_keeps_its_bookings_without_occupancy(
    admin: TestClient, add: Add
) -> None:
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    add(item, box, at("05"))
    admin.patch(f"{RESOURCES}/{box}", json={"is_active": False})

    found = report(admin)
    assert found["current"]["totals"]["total"] == 1
    assert found["current"]["occupancy"] is None
    assert found["resources"][0]["available_minutes"] is None


def test_empty_report(admin: TestClient) -> None:
    found = report(admin)
    assert found["current"]["totals"]["total"] == 0
    assert found["current"]["occupancy"] is None
    assert found["days"] == found["calendars"] == found["resources"] == found["hours"] == []
    for url in (CSV, XLSX):
        assert admin.get(url, params=LAST_WEEK).status_code == 200


@pytest.mark.parametrize("last", ["2026-05-03", "2027-05-05"])
def test_range_is_limited(admin: TestClient, last: str) -> None:
    for url in (SUMMARY, CSV, XLSX):
        assert code(admin.get(url, params={"from": "2026-05-04", "to": last})) == "VALIDATION_ERROR"


FIELDS = [
    {"label": "Carga", "type": "select", "options": ["A granel"]},
    {"label": "Frágil", "type": "boolean"},
    {"label": "Pedido", "type": "number"},
    {"label": "Retira el", "type": "date"},
]
ANSWERS = {"carga": "a_granel", "fragil": True, "pedido": 12.5, "retira_el": "2026-05-20"}


def test_csv_is_readable_and_safe(
    admin: TestClient, add: Add, caplog: pytest.LogCaptureFixture
) -> None:
    box = resource(admin, "Andén 1", location="Norte", timezone="America/Lima")
    item = calendar(admin, box)
    admin.put(f"{CALENDARS}/{item}/fields", json={"fields": FIELDS})
    add(item, box, at("05", 10), subject='=HYPERLINK("http://malo")', extra_data=ANSWERS)
    add(item, box, at("06", 10), subject="Ñandú, S.A.")

    with caplog.at_level(logging.INFO, "app.reports"):
        response = admin.get(CSV, params=LAST_WEEK)
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    name = 'attachment; filename="reporte-2026-05-04-a-2026-05-10.csv"'
    assert response.headers["content-disposition"] == name
    assert response.content.startswith(b"\xef\xbb\xbf")
    first, second = csv.DictReader(io.StringIO(response.content.decode("utf-8-sig")))
    assert first["Fecha"] == "2026-05-05"
    # La hora de Lima, no la de la empresa.
    assert (first["Inicio"], first["Término"]) == ("09:00", "10:00")
    assert first["Cliente o asunto"] == '\'=HYPERLINK("http://malo")'
    answers = [first[key] for key in ("Carga", "Frágil", "Pedido", "Retira el")]
    assert answers == ["A granel", "Sí", "12.5", "2026-05-20"]
    assert second["Cliente o asunto"] == "Ñandú, S.A."
    assert second["Carga"] == ""
    record = next(item for item in caplog.records if item.message == "report_exported")
    assert record.rows == 2  # type: ignore[attr-defined]


def test_xlsx_has_every_sheet_and_no_formulas(admin: TestClient, add: Add) -> None:
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    add(item, box, at("05"), subject="=1+1")

    response = admin.get(XLSX, params={**LAST_WEEK, "calendar_id": item})
    assert response.headers["content-type"].startswith("application/vnd.openxmlformats")
    with zipfile.ZipFile(io.BytesIO(response.content)) as book_file:
        workbook = book_file.read("xl/workbook.xml").decode()
        sheets = [
            book_file.read(name).decode()
            for name in sorted(book_file.namelist())
            if name.startswith("xl/worksheets/sheet")
        ]
        assert "xl/charts/chart1.xml" in book_file.namelist()
    names = re.findall(r'<sheet name="(.+?)"', workbook)
    assert names == ["Resumen", "Por día", "Por calendario", "Por recurso", "Reservas"]
    assert "Consulta" in sheets[0]
    assert "=1+1" in sheets[4]
    assert not any("<f>" in sheet for sheet in sheets)


def test_export_has_a_limit(admin: TestClient, add: Add, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.modules.reports.application.MAX_EXPORT_ROWS", 1)
    box = resource(admin, "Box 1")
    item = calendar(admin, box)
    add(item, box, at("05"))
    add(item, box, at("06"))
    response = admin.get(CSV, params=LAST_WEEK)
    assert (response.status_code, code(response)) == (422, "REPORT_TOO_LARGE")


def test_dashboard_tells_how_the_day_goes(admin: TestClient, add: Add, clock: FakeClock) -> None:
    """Es lunes a las 8; los recursos atienden de 9 a 11."""
    box, other = resource(admin, "Box 1"), resource(admin, "Box 2")
    item = calendar(admin, box, other)
    block(admin, [other], MONDAY)
    instant = datetime.fromisoformat(at("11", 8))
    add(item, box, at("11"), "confirmed", arrived_at=instant, service_started_at=instant)
    add(item, box, at("11", 10), "confirmed", arrived_at=instant)
    add(item, other, at("11"), "cancelled")
    add(item, box, at("08"), "confirmed")
    book(admin, item, box, NINE)
    book(admin, item, other, TEN)

    found = admin.get(DASHBOARD).json()
    assert found["today"] == MONDAY
    assert found["totals"] == {
        "total": 3,
        "confirmed": 2,
        "completed": 0,
        "no_show": 0,
        "cancelled": 1,
    }
    assert (found["waiting"], found["in_service"]) == (1, 1)
    assert found["occupancy"] == 1
    # El que hoy está bloqueado no aparece.
    assert [x["name"] for x in found["resources"]] == ["Box 1"]
    assert [x["start_at"] for x in found["upcoming"]] == [at("11"), at("11", 10), NINE, TEN]
    assert [(x["day"], x["total"]) for x in found["days"][:3]] == [
        (MONDAY, 2),
        (TUESDAY, 2),
        ("2026-05-13", 0),
    ]
    assert len(found["days"]) == 7
    assert (found["unclosed"], found["unclosed_since"]) == (1, "2026-04-11")

    # Lo que termina sale de las próximas.
    clock.advance(hours=1)
    assert admin.get(DASHBOARD).status_code == 200
    clock.advance(hours=1)
    assert len(admin.get(DASHBOARD).json()["upcoming"]) == 3


def test_answers_are_compressed(admin: TestClient) -> None:
    response = admin.get("/api/v1/calendar-templates", headers={"Accept-Encoding": "gzip"})
    assert response.headers["content-encoding"] == "gzip"
