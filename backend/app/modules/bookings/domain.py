"""Estados de una reserva y valores de su formulario. Sin FastAPI ni SQLAlchemy."""

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo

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
    ARRIVED = "arrived"
    STARTED = "started"
    STEP_UNDONE = "step_undone"
    COMPLETED = "completed"
    NO_SHOW = "no_show"


class Step(StrEnum):
    """Lo que se registra al atender. El valor es el tramo final de la dirección en la API."""

    ARRIVE = "arrive"
    START = "start"
    COMPLETE = "complete"
    NO_SHOW = "no-show"
    UNDO = "undo-step"


@dataclass(frozen=True)
class Progress:
    """Avance de una reserva confirmada y lo que permite su calendario."""

    start_at: datetime
    arrived_at: datetime | None
    service_started_at: datetime | None
    day_flow: bool
    allow_no_show: bool


def available_steps(progress: Progress, now: datetime, timezone: ZoneInfo) -> list[Step]:
    """Única fuente de la regla: la usan la validación y los botones (DR-21, DR-45)."""
    arrived = progress.arrived_at is not None
    started = progress.service_started_at is not None
    begun = now >= progress.start_at
    same_day = now.astimezone(timezone).date() == progress.start_at.astimezone(timezone).date()
    allowed = {
        Step.ARRIVE: progress.day_flow and not arrived and same_day,
        # Sin llegada marcada, iniciar registra ambas: rige el mismo día.
        Step.START: progress.day_flow and not started and (arrived or same_day),
        Step.COMPLETE: started or begun,
        Step.NO_SHOW: progress.allow_no_show and begun and not arrived,
        Step.UNDO: arrived,
    }
    return [step for step, possible in allowed.items() if possible]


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
