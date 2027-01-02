"""Campos extra y plantillas de rubro (RF-09, RF-25; DR-27 a DR-30, DR-46)."""

import uuid
from collections import Counter

import pytest
from fastapi.testclient import TestClient

from app.modules.availability.domain import WeeklyWindow, has_touching_windows
from app.modules.catalog.domain import MAX_ACTIVE_FIELDS, make_key
from app.modules.catalog.templates import Template, load_templates
from tests.test_catalog import CALENDAR, CALENDARS, RESOURCES, add_resource, window

FROM_TEMPLATE = f"{CALENDARS}/from-template"
SELECT = {"label": "Tipo de carga", "type": "select", "options": ["Granel", "Refrigerada"]}


@pytest.fixture
def form(admin: TestClient) -> str:
    return f"{CALENDARS}/{admin.post(CALENDARS, json=CALENDAR).json()['id']}/fields"


def put(client: TestClient, url: str, *fields: dict[str, object]) -> list[dict[str, object]]:
    response = client.put(url, json={"fields": fields})
    assert response.status_code == 200, response.text
    result: list[dict[str, object]] = response.json()["fields"]
    return result


def editable(field: dict[str, object], **changes: object) -> dict[str, object]:
    """Un campo leído, tal como lo vuelve a enviar la pantalla."""
    options = [item["label"] for item in field["options"] or [] if item["is_active"]]  # type: ignore[attr-defined]
    sent = {name: value for name, value in field.items() if name != "key"}
    return {**sent, "options": options, **changes}


def test_form_keeps_order_and_derives_stable_keys(admin: TestClient, form: str) -> None:
    plate, load = put(
        admin, form, {"label": "Patente Nº", "type": "text", "required": True}, SELECT
    )

    assert (plate["key"], plate["required"], plate["options"]) == ("patente_no", True, None)
    assert load["options"] == [
        {"value": "granel", "label": "Granel", "is_active": True},
        {"value": "refrigerada", "label": "Refrigerada", "is_active": True},
    ]
    moved = put(admin, form, editable(load), editable(plate, label="Matrícula"))
    assert [(item["key"], item["label"]) for item in moved] == [
        ("tipo_de_carga", "Tipo de carga"),
        ("patente_no", "Matrícula"),
    ]
    assert admin.get(form).json() == {"fields": moved}


def test_fields_and_options_are_deactivated_but_never_lost(admin: TestClient, form: str) -> None:
    """DR-30: las reservas anteriores aún usan esos valores."""
    plate, load = put(admin, form, {"label": "Patente", "type": "text"}, SELECT)

    kept, removed = put(admin, form, editable(load, options=["refrigerada", "Seca"]))

    assert (removed["id"], removed["is_active"]) == (plate["id"], False)
    assert kept["options"] == [
        {"value": "refrigerada", "label": "refrigerada", "is_active": True},
        {"value": "seca", "label": "Seca", "is_active": True},
        {"value": "granel", "label": "Granel", "is_active": False},
    ]
    again = put(admin, form, editable(kept, options=["Granel"]), editable(removed, is_active=True))
    assert again[0]["options"][0] == {"value": "granel", "label": "Granel", "is_active": True}  # type: ignore[index]
    assert (again[1]["key"], again[1]["is_active"]) == ("patente", True)
    # Una clave usada no se reutiliza, aunque el campo esté inactivo.
    put(admin, form)
    assert put(admin, form, {"label": "Patente", "type": "number"})[0]["key"] == "patente_2"


def test_only_ten_active_fields(admin: TestClient, form: str) -> None:
    many = [{"label": f"Campo {index}", "type": "text"} for index in range(MAX_ACTIVE_FIELDS)]
    saved = put(admin, form, *many)
    extra = {"label": "Once", "type": "text"}

    rejected = admin.put(form, json={"fields": [*map(editable, saved), extra]})

    assert (rejected.status_code, rejected.json()["code"]) == (422, "FIELD_LIMIT_REACHED")
    swapped = put(
        admin, form, *map(editable, saved[1:]), editable(saved[0], is_active=False), extra
    )
    assert sum(bool(item["is_active"]) for item in swapped) == MAX_ACTIVE_FIELDS


def test_type_is_immutable_and_form_stays_intact(admin: TestClient, form: str) -> None:
    saved = put(admin, form, {"label": "Kilos", "type": "number"})

    response = admin.put(form, json={"fields": [editable(saved[0], type="text", label="X")]})

    assert response.json()["code"] == "FIELD_TYPE_IMMUTABLE"
    assert admin.get(form).json()["fields"] == saved


@pytest.mark.parametrize(
    ("fields", "code"),
    [
        ([{"label": " ", "type": "text"}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "file"}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "select"}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "text", "options": ["x"]}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "select", "options": ["x", "X"]}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "text", "key": "a"}], "VALIDATION_ERROR"),
        ([{"label": "A", "type": "text"}, {"label": "a", "type": "date"}], "DUPLICATE_VALUE"),
        ([{"id": str(uuid.uuid4()), "label": "A", "type": "text"}], "NOT_FOUND"),
    ],
)
def test_invalid_forms_are_rejected(
    admin: TestClient, form: str, fields: list[dict[str, object]], code: str
) -> None:
    assert admin.put(form, json={"fields": fields}).json()["code"] == code


def test_a_field_of_another_calendar_cannot_be_edited(admin: TestClient, form: str) -> None:
    saved = put(admin, form, {"label": "Patente", "type": "text"})
    other = admin.post(CALENDARS, json={**CALENDAR, "name": "Otro"}).json()["id"]

    response = admin.put(f"{CALENDARS}/{other}/fields", json={"fields": [editable(saved[0])]})

    assert response.json()["code"] == "NOT_FOUND"


def test_keys_are_safe_for_any_label() -> None:
    assert make_key("  ¿Nº 1?  ", ()) == "no_1"
    assert make_key("20 pies", ()) == "campo_20_pies"
    assert make_key("日本", ()) == "campo"
    assert make_key("Patente", {"patente", "patente_2"}) == "patente_3"
    assert len(make_key("a" * 80, {"a" * 36})) <= 40


@pytest.mark.parametrize("template", load_templates(), ids=lambda template: template.key)
def test_each_template_creates_a_usable_calendar(admin: TestClient, template: Template) -> None:
    body = {
        "template": template.key,
        "name": template.calendar.name,
        "new_resources": template.resources,
        "location": "Sede Central",
    }
    calendar = admin.post(FROM_TEMPLATE, json=body).json()

    assert len(calendar["resource_ids"]) == len(template.resources) > 0
    resources = admin.get(RESOURCES).json()["items"]
    assert {(item["location"], item["has_schedule"]) for item in resources} == {
        ("Sede Central", True)
    }
    windows = admin.get(f"{RESOURCES}/{resources[0]['id']}/availability").json()["windows"]
    assert not has_touching_windows(WeeklyWindow(**item) for item in windows)
    # La reserva más corta cabe en cada tramo; la más larga, en al menos uno.
    lengths = [item["end_minute"] - item["start_minute"] for item in windows]
    block = calendar["block_minutes"]
    assert min(lengths) >= block
    assert max(lengths) >= block * calendar["max_blocks"]
    fields = admin.get(f"{CALENDARS}/{calendar['id']}/fields").json()["fields"]
    assert [item["label"] for item in fields] == [item.label for item in template.fields]
    # Nada se muestra en la pantalla de sala sin que la empresa lo decida.
    assert not any(item["visible_on_display"] for item in fields)
    assert not calendar["show_subject_on_display"]


def test_templates_are_distinct_and_listed(admin: TestClient) -> None:
    items = admin.get("/api/v1/calendar-templates").json()["items"]

    assert len(items) == len(load_templates()) >= 14
    for attribute in ("key", "title"):
        assert max(Counter(item[attribute] for item in items).values()) == 1


def test_deliveries_and_pickups_share_the_same_docks(admin: TestClient) -> None:
    """DR-41: compartir el andén impide citar dos camiones a la vez."""
    dock = add_resource(admin, "Andén 1")
    schedule = {"windows": [window(1, 0, 1440)]}
    admin.put(f"{RESOURCES}/{dock}/availability", json=schedule)

    for template in ("warehouse_delivery", "warehouse_pickup"):
        body = {"template": template, "name": template, "resource_ids": [dock]}
        created = admin.post(FROM_TEMPLATE, json=body)
        assert created.json()["resource_ids"] == [dock]

    assert admin.get(RESOURCES).json()["total"] == 1
    assert admin.get(f"{RESOURCES}/{dock}/availability").json() == schedule


def test_two_warehouses_may_repeat_dock_names(admin: TestClient) -> None:
    for place, status in (("Bodega Norte", 201), ("Bodega Sur", 201), ("bodega norte", 409)):
        body = {"name": "Andén 1", "location": place}
        assert admin.post(RESOURCES, json=body).status_code == status


def test_resources_are_listed_by_location(admin: TestClient) -> None:
    for name, place in (("B", "Sur"), ("A", "Sur"), ("C", "Norte"), ("D", None)):
        admin.post(RESOURCES, json={"name": name, "location": place})

    assert [item["name"] for item in admin.get(RESOURCES).json()["items"]] == ["D", "C", "A", "B"]


def test_failed_template_creates_nothing(admin: TestClient) -> None:
    add_resource(admin, "Andén 2")
    body = {
        "template": "warehouse_pickup",
        "name": "Retiro",
        "new_resources": ["Andén 1", "Andén 2"],
    }

    assert admin.post(FROM_TEMPLATE, json=body).json()["code"] == "DUPLICATE_VALUE"
    missing = {**body, "new_resources": [], "resource_ids": [str(uuid.uuid4())]}
    assert admin.post(FROM_TEMPLATE, json=missing).json()["code"] == "NOT_FOUND"
    assert admin.post(FROM_TEMPLATE, json={**body, "template": "x"}).json()["code"] == "NOT_FOUND"
    empty = {**body, "new_resources": []}
    assert admin.post(FROM_TEMPLATE, json=empty).json()["code"] == "VALIDATION_ERROR"

    assert admin.get(CALENDARS).json()["total"] == 0
    assert admin.get(RESOURCES).json()["total"] == 1
