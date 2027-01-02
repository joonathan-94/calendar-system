"""Vista de sala (RF-17): lo que falta por atender hoy, con lo mínimo necesario (DR-40)."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import lazyload

from app.core.database import Clock, SessionFactory
from app.modules.bookings.agenda import SummaryItem, summarize
from app.modules.bookings.domain import BookingStatus
from app.modules.bookings.infrastructure import Booking, bookings_with_names
from app.modules.catalog.infrastructure import Calendar, CalendarField, Resource
from app.modules.settings.infrastructure import CompanySettings


class DisplayProgress(StrEnum):
    ARRIVED = "arrived"
    IN_SERVICE = "in_service"


@dataclass(frozen=True)
class DisplayEntry:
    id: uuid.UUID
    resource_name: str
    resource_location: str | None
    timezone: str
    start_at: datetime
    end_at: datetime
    progress: DisplayProgress | None
    subject: str | None
    """Solo si el calendario lo permite; por defecto no se envía."""
    details: Sequence[SummaryItem]


@dataclass(frozen=True)
class Display:
    now: datetime
    show_logo: bool
    calendars: Sequence[Calendar]
    resources: Sequence[Resource]
    entries: Sequence[DisplayEntry]


@dataclass(frozen=True)
class DisplayService:
    sessions: SessionFactory
    clock: Clock

    def get(self, calendar_id: uuid.UUID | None, resource_id: uuid.UUID | None) -> Display:
        now = self.clock()
        query = bookings_with_names().where(
            Booking.status == BookingStatus.CONFIRMED,
            # El día local de cada recurso se comprueba después.
            Booking.start_at > now - timedelta(days=1),
            Booking.start_at < now + timedelta(days=1),
            # Lo que ya pasó se retira, salvo que la persona siga esperando o en atención.
            or_(Booking.end_at > now, Booking.arrived_at.is_not(None)),
        )
        if calendar_id is not None:
            query = query.where(Booking.calendar_id == calendar_id)
        if resource_id is not None:
            query = query.where(Booking.resource_id == resource_id)
        with self.sessions() as db:
            company = db.get_one(CompanySettings, 1)
            bookings = db.scalars(
                query.order_by(Booking.start_at, Resource.name, Booking.id).join(
                    Resource, Resource.id == Booking.resource_id
                )
            ).all()
            fields: dict[uuid.UUID, list[CalendarField]] = {}
            for field in db.scalars(
                select(CalendarField)
                .where(
                    CalendarField.calendar_id.in_({item.calendar_id for item in bookings}),
                    CalendarField.visible_on_display.is_(True),
                    CalendarField.is_active.is_(True),
                )
                .order_by(CalendarField.position)
            ):
                fields.setdefault(field.calendar_id, []).append(field)
            return Display(
                now=now.astimezone(ZoneInfo(company.timezone)),
                show_logo=company.show_logo_on_display,
                calendars=db.scalars(
                    select(Calendar)
                    .options(lazyload(Calendar.links))
                    .where(Calendar.is_active.is_(True))
                    .order_by(Calendar.name)
                ).all(),
                resources=db.scalars(
                    select(Resource)
                    .options(lazyload(Resource.rules))
                    .where(Resource.is_active.is_(True))
                    .order_by(Resource.name, Resource.id)
                ).all(),
                entries=[
                    _entry(item, zone, fields.get(item.calendar_id, ()))
                    for item in bookings
                    for zone in [item.resource.timezone or company.timezone]
                    if _is_today(item, now, ZoneInfo(zone))
                ],
            )


def _is_today(booking: Booking, now: datetime, zone: ZoneInfo) -> bool:
    return booking.start_at.astimezone(zone).date() == now.astimezone(zone).date()


def _entry(booking: Booking, timezone: str, fields: Sequence[CalendarField]) -> DisplayEntry:
    zone = ZoneInfo(timezone)
    progress = None
    if booking.service_started_at is not None:
        progress = DisplayProgress.IN_SERVICE
    elif booking.arrived_at is not None:
        progress = DisplayProgress.ARRIVED
    return DisplayEntry(
        id=booking.id,
        resource_name=booking.resource.name,
        resource_location=booking.resource.location,
        timezone=timezone,
        start_at=booking.start_at.astimezone(zone),
        end_at=booking.end_at.astimezone(zone),
        progress=progress,
        subject=booking.subject if booking.calendar.show_subject_on_display else None,
        details=summarize(fields, booking),
    )
