"""Administración de calendarios, recursos y formularios (RF-05, RF-06, RF-09, RF-25)."""

import uuid
from collections.abc import Mapping, Sequence, Set
from dataclasses import dataclass

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.affected import count_newly_affected
from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.infrastructure import AvailabilityRule
from app.modules.catalog.domain import (
    MAX_ACTIVE_FIELDS,
    FieldType,
    has_repeated,
    leaves_bookable_time,
    make_key,
)
from app.modules.catalog.infrastructure import (
    Calendar,
    CalendarField,
    CalendarResource,
    Resource,
)


@dataclass(frozen=True)
class FieldValues:
    id: uuid.UUID | None
    label: str
    type: FieldType
    required: bool
    options: Sequence[str]
    show_in_summary: bool
    visible_on_display: bool
    is_active: bool


@dataclass(frozen=True)
class CatalogService:
    sessions: SessionFactory
    clock: Clock

    def list_calendars(self, limit: int, offset: int) -> tuple[Sequence[Calendar], int]:
        with self.sessions() as db:
            return _page(db, Calendar, limit, offset)

    def create_calendar(self, values: Mapping[str, object]) -> Calendar:
        with self.sessions.begin() as db:
            return _save(db, Calendar(**values))

    def update_calendar(self, calendar_id: uuid.UUID, changes: Mapping[str, object]) -> Calendar:
        with self.sessions.begin() as db:
            calendar = _lock(db, Calendar, calendar_id)
            for name, value in changes.items():
                setattr(calendar, name, value)
            return _save(db, calendar)

    def set_resources(self, calendar_id: uuid.UUID, resource_ids: Set[uuid.UUID]) -> Calendar:
        """Deja activas exactamente estas asociaciones; las demás se desactivan (docs/06)."""
        with self.sessions.begin() as db:
            calendar = _lock(db, Calendar, calendar_id)
            _require_resources(db, resource_ids)
            for link in calendar.links:
                link.is_active = link.resource_id in resource_ids
            for resource_id in resource_ids - {link.resource_id for link in calendar.links}:
                calendar.links.append(CalendarResource(resource_id=resource_id, is_active=True))
            return _save(db, calendar)

    def create_configured(
        self,
        calendar: Mapping[str, object],
        fields: Sequence[FieldValues],
        resource_ids: Set[uuid.UUID],
        new_resources: Sequence[Mapping[str, object]],
        windows: Sequence[WeeklyWindow],
    ) -> Calendar:
        """Crea un calendario listo para usar: todo o nada (DR-46).

        Los recursos existentes conservan su horario; `windows` es solo para los nuevos.
        """
        with self.sessions.begin() as db:
            _require_resources(db, resource_ids)
            created = [
                Resource(**values, rules=[AvailabilityRule(**item._asdict()) for item in windows])
                for values in new_resources
            ]
            db.add_all(created)
            item = _save(db, Calendar(**calendar))
            db.add_all(_merge_fields(item.id, [], fields))
            for resource_id in resource_ids | {resource.id for resource in created}:
                item.links.append(CalendarResource(resource_id=resource_id, is_active=True))
            return _save(db, item)

    def get_fields(self, calendar_id: uuid.UUID) -> Sequence[CalendarField]:
        with self.sessions() as db:
            if db.get(Calendar, calendar_id) is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            return _fields(db, calendar_id)

    def replace_fields(
        self, calendar_id: uuid.UUID, values: Sequence[FieldValues]
    ) -> Sequence[CalendarField]:
        with self.sessions.begin() as db:
            _lock(db, Calendar, calendar_id)
            fields = _merge_fields(calendar_id, _fields(db, calendar_id), values)
            db.add_all(fields)
            return fields

    def list_resources(self, limit: int, offset: int) -> tuple[Sequence[Resource], int]:
        with self.sessions() as db:
            return _page(db, Resource, limit, offset)

    def create_resource(self, values: Mapping[str, object]) -> Resource:
        with self.sessions.begin() as db:
            return _save(db, Resource(**values))

    def update_resource(
        self, resource_id: uuid.UUID, changes: Mapping[str, object]
    ) -> tuple[Resource, int]:
        """También informa cuántas reservas dejó fuera (DR-36)."""
        with self.sessions.begin() as db:
            resource = _lock(db, Resource, resource_id)

            def change() -> None:
                for name, value in changes.items():
                    setattr(resource, name, value)

            affected = count_newly_affected(db, self.clock(), [resource_id], change)
            return _save(db, resource), affected


def _page[T: (Calendar, Resource)](
    db: Session, model: type[T], limit: int, offset: int
) -> tuple[Sequence[T], int]:
    total = db.scalar(select(func.count()).select_from(model)) or 0
    order: list[ColumnElement[str]] = [func.lower(model.name)]
    if model is Resource:
        # Con varias bodegas o sedes, cada una se ve junta.
        order.insert(0, func.coalesce(func.lower(Resource.location), ""))
    query = select(model).order_by(*order, model.id)
    return db.scalars(query.limit(limit).offset(offset)).all(), total


def _lock[T: (Calendar, Resource)](db: Session, model: type[T], item_id: uuid.UUID) -> T:
    item = db.get(model, item_id, with_for_update=True)
    if item is None:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    return item


def _save[T: (Calendar, Resource)](db: Session, item: T) -> T:
    if isinstance(item, Calendar) and not leaves_bookable_time(
        item.min_notice_minutes, item.max_advance_days
    ):
        raise AppError(
            422, "CALENDAR_RANGE_INVALID", "La anticipación mínima supera el plazo para reservar"
        )
    db.add(item)
    db.flush()
    db.refresh(item)
    return item


def _require_resources(db: Session, resource_ids: Set[uuid.UUID]) -> None:
    known = db.scalars(select(Resource.id).where(Resource.id.in_(resource_ids))).all()
    if len(known) != len(resource_ids):
        raise AppError(404, "NOT_FOUND", "No encontrado")


def _fields(db: Session, calendar_id: uuid.UUID) -> Sequence[CalendarField]:
    query = select(CalendarField).where(CalendarField.calendar_id == calendar_id)
    return db.scalars(query.order_by(CalendarField.position)).all()


def _merge_fields(
    calendar_id: uuid.UUID, current: Sequence[CalendarField], values: Sequence[FieldValues]
) -> list[CalendarField]:
    """Aplica el formulario pedido sin borrar campos ni cambiar claves o tipos."""
    active = [item.label for item in values if item.is_active]
    if len(active) > MAX_ACTIVE_FIELDS:
        raise AppError(
            422, "FIELD_LIMIT_REACHED", f"Máximo {MAX_ACTIVE_FIELDS} campos activos por calendario"
        )
    if has_repeated(active):
        raise AppError(409, "DUPLICATE_VALUE", "Hay campos con el mismo nombre")

    by_id = {field.id: field for field in current}
    keys = {field.key for field in current}
    result = []
    for item in values:
        if item.id is None:
            key = make_key(item.label, keys)
            keys.add(key)
            field = CalendarField(calendar_id=calendar_id, key=key, type=item.type, options=None)
        elif item.id not in by_id:
            raise AppError(404, "NOT_FOUND", "No encontrado")
        else:
            field = by_id.pop(item.id)
            if field.type != item.type:
                raise AppError(422, "FIELD_TYPE_IMMUTABLE", "El tipo de un campo no se cambia")
        if item.type is FieldType.SELECT:
            field.options = _merge_options(field.options or [], item.options)
        for name in ("label", "required", "show_in_summary", "visible_on_display", "is_active"):
            setattr(field, name, getattr(item, name))
        result.append(field)
    for field in by_id.values():
        field.is_active = False
        result.append(field)
    for position, field in enumerate(result):
        field.position = position
    return result


def _merge_options(
    current: Sequence[Mapping[str, object]], labels: Sequence[str]
) -> list[dict[str, object]]:
    """Las opciones quitadas se conservan inactivas: las reservas anteriores aún las usan."""
    by_label = {str(option["label"]).casefold(): dict(option) for option in current}
    values = {str(option["value"]) for option in current}
    result: list[dict[str, object]] = []
    for label in labels:
        option = by_label.pop(label.casefold(), None)
        if option is None:
            option = {"value": make_key(label, values)}
            values.add(str(option["value"]))
        result.append({**option, "label": label, "is_active": True})
    return result + [{**option, "is_active": False} for option in by_label.values()]
