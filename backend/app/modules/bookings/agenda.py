"""Agenda por día y semana (RF-12). Devuelve el rango completo, sin páginas."""

import uuid
from collections.abc import Mapping, Sequence, Set
from dataclasses import dataclass
from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.affected import affected_bookings
from app.modules.availability.infrastructure import AvailabilityBlock
from app.modules.availability.slot_search import ONE_DAY, load_blocks
from app.modules.bookings.domain import BookingStatus, FieldValue
from app.modules.bookings.infrastructure import Booking, visible_bookings
from app.modules.catalog.infrastructure import Calendar, CalendarField, Resource
from app.modules.identity.domain import Actor
from app.modules.settings.infrastructure import CompanySettings

MAX_AGENDA_DAYS = 7


@dataclass(frozen=True)
class AgendaFilter:
    first: date
    last: date
    """Fechas inclusive, en la hora local de cada recurso."""
    calendar_id: uuid.UUID | None = None
    resource_id: uuid.UUID | None = None


@dataclass(frozen=True)
class SummaryItem:
    """Dato del formulario que se muestra en la tarjeta; una lista ya trae su etiqueta."""

    label: str
    type: str
    value: FieldValue


@dataclass(frozen=True)
class Agenda:
    resources: Sequence[Resource]
    blocks: Sequence[AvailabilityBlock]
    bookings: Sequence[Booking]
    affected: Set[uuid.UUID]
    fields: Mapping[uuid.UUID, Sequence[CalendarField]]

    def summary(self, booking: Booking) -> list[SummaryItem]:
        return summarize(self.fields.get(booking.calendar_id, ()), booking)


def summarize(fields: Sequence[CalendarField], booking: Booking) -> list[SummaryItem]:
    return [
        SummaryItem(field.label, field.type, _readable(field, booking.extra_data[field.key]))
        for field in fields
        if field.key in booking.extra_data
    ]


def _readable(field: CalendarField, value: FieldValue) -> FieldValue:
    options = {option["value"]: str(option["label"]) for option in field.options or []}
    return options.get(value, value)


@dataclass(frozen=True)
class AgendaService:
    sessions: SessionFactory
    clock: Clock

    def get(self, actor: Actor, search: AgendaFilter) -> Agenda:
        if not 0 <= (search.last - search.first).days < MAX_AGENDA_DAYS:
            raise AppError(422, "VALIDATION_ERROR", f"Pida de 1 a {MAX_AGENDA_DAYS} días")
        # Un día extra por lado: la fecha local del recurso puede diferir de la fecha UTC.
        utc = ZoneInfo("UTC")
        since = datetime.combine(search.first - ONE_DAY, time(), utc)
        until = datetime.combine(search.last + 2 * ONE_DAY, time(), utc)
        with self.sessions() as db:
            company = ZoneInfo(db.get_one(CompanySettings, 1).timezone)
            query = visible_bookings(actor).where(
                Booking.status != BookingStatus.CANCELLED,
                Booking.start_at >= since,
                Booking.start_at < until,
            )
            if search.resource_id is not None:
                query = query.where(Booking.resource_id == search.resource_id)
            bookings = [
                item
                for item in db.scalars(query.order_by(Booking.start_at, Booking.id))
                if search.first <= _local_date(item, company) <= search.last
            ]
            resources = self._resources(db, search, bookings)
            shown = {item.id for item in resources}
            bookings = [item for item in bookings if item.resource_id in shown]
            fields: dict[uuid.UUID, list[CalendarField]] = {}
            for field in db.scalars(
                select(CalendarField)
                .where(
                    CalendarField.calendar_id.in_({item.calendar_id for item in bookings}),
                    CalendarField.show_in_summary.is_(True),
                    CalendarField.is_active.is_(True),
                )
                .order_by(CalendarField.position)
            ):
                fields.setdefault(field.calendar_id, []).append(field)
            return Agenda(
                resources=resources,
                blocks=load_blocks(db, shown, search.first, search.last),
                bookings=bookings,
                affected=affected_bookings(db, self.clock(), shown, until=until),
                fields=fields,
            )

    def _resources(
        self, db: Session, search: AgendaFilter, bookings: Sequence[Booking]
    ) -> Sequence[Resource]:
        """Los activos, y los que dejaron de estarlo pero aún tienen reservas en el rango.

        Con un calendario elegido, los recursos que lo atienden. Sus reservas de otros
        calendarios también se devuelven: si no, parecerían libres (DR-41).
        """
        query = select(Resource)
        if search.calendar_id is None:
            wanted = {item.resource_id for item in bookings}
            query = query.where(Resource.is_active.is_(True) | Resource.id.in_(wanted))
        else:
            calendar = db.get(Calendar, search.calendar_id)
            if calendar is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            wanted = {
                item.resource_id for item in bookings if item.calendar_id == search.calendar_id
            }
            linked = Resource.is_active.is_(True) & Resource.id.in_(calendar.resource_ids)
            query = query.where(linked | Resource.id.in_(wanted))
        if search.resource_id is not None:
            query = query.where(Resource.id == search.resource_id)
        return sorted(
            db.scalars(query),
            key=lambda item: ((item.location or "").casefold(), item.name.casefold(), item.id),
        )


def _local_date(booking: Booking, company: ZoneInfo) -> date:
    name = booking.resource.timezone
    return booking.start_at.astimezone(ZoneInfo(name) if name else company).date()
