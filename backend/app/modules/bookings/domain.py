"""Estados de una reserva y valores de su formulario. Sin FastAPI ni SQLAlchemy."""

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum

from app.modules.catalog.domain import FieldType

MAX_TEXT = 500
MAX_NUMBER = 1e12
FieldValue = str | int | float | bool
ExtraData = dict[str, FieldValue]


class BookingStatus(StrEnum):
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    NO_SHOW = "no_show"


class EventType(StrEnum):
    CREATED = "created"
    RESCHEDULED = "rescheduled"
    UPDATED = "updated"
    CANCELLED = "cancelled"


def change_closes_at(start: datetime, window_minutes: int) -> datetime:
    """Último instante para cancelar o reprogramar sin excepción (DR-23)."""
    return start - timedelta(minutes=window_minutes)


@dataclass(frozen=True)
class FormField:
    key: str
    type: FieldType
    required: bool
    is_active: bool
    options: Sequence[str] = ()
    """Solo las opciones vigentes."""


class InvalidForm(Exception):
    """Motivo por clave; nunca incluye el valor, que puede ser un dato personal."""

    def __init__(self, problems: Mapping[str, str]) -> None:
        super().__init__("Formulario no válido")
        self.problems = problems


def _problem(field: FormField, value: FieldValue, previous: FieldValue | None) -> str | None:
    match field.type:
        case FieldType.TEXT:
            valid = isinstance(value, str) and len(value) <= MAX_TEXT and "\x00" not in value
        case FieldType.NUMBER:
            valid = (
                isinstance(value, int | float)
                and not isinstance(value, bool)
                and math.isfinite(value)
                and abs(value) <= MAX_NUMBER
            )
        case FieldType.BOOLEAN:
            valid = isinstance(value, bool)
        case FieldType.SELECT:
            # Una opción retirada se conserva en las reservas que ya la tenían (DR-30).
            valid = value in field.options or value == previous
        case FieldType.DATE:
            try:
                valid = date.fromisoformat(str(value)).isoformat() == value
            except ValueError:
                valid = False
    return None if valid else "Valor no válido"


def validate_form(
    fields: Sequence[FormField],
    sent: Mapping[str, FieldValue | None],
    previous: Mapping[str, FieldValue] | None = None,
) -> ExtraData:
    """Valores a guardar: los enviados y los de campos ya retirados (DR-28 a DR-30)."""
    previous = previous or {}
    active = {field.key: field for field in fields if field.is_active}
    problems = {key: "Campo desconocido" for key in sent if key not in active}
    result = {key: value for key, value in previous.items() if key not in active}
    for key, field in active.items():
        value = sent.get(key)
        if isinstance(value, str):
            value = value.strip() or None
        # Un sí o no obligatorio exige responder que sí.
        if value is None or (field.required and value is False):
            if field.required:
                problems[key] = "Falta este dato"
            continue
        if problem := _problem(field, value, previous.get(key)):
            problems[key] = problem
        else:
            result[key] = value
    if problems:
        raise InvalidForm(problems)
    return result
