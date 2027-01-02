"""Panel de inicio, reportes y su exportación (RF-29, RF-30). Solo lectura."""

import logging
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, Date, Select, cast, func, select
from sqlalchemy.orm import Session

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.slot_search import Agenda, load_blocks, weekly_windows
from app.modules.availability.slots import limit_instant
from app.modules.bookings.domain import BookingStatus
from app.modules.bookings.infrastructure import Booking, visible_bookings
from app.modules.catalog.infrastructure import Calendar, CalendarField, Resource
from app.modules.identity.domain import Actor
from app.modules.identity.infrastructure import User
from app.modules.reports.domain import (
    ONE_DAY,
    Tally,
    available_minutes,
    occupancy,
    previous_period,
    tally_of,
)
from app.modules.settings.infrastructure import CompanySettings

MAX_REPORT_DAYS = 366
MAX_EXPORT_ROWS = 50_000
UPCOMING = 6
DAYS_AHEAD = 7
DAYS_BACK = 30

logger = logging.getLogger("app.reports")


@dataclass(frozen=True)
class ReportFilter:
    first: date
    last: date
    """Fechas inclusive, en la zona horaria de la empresa."""
    calendar_id: uuid.UUID | None = None
    resource_id: uuid.UUID | None = None


@dataclass(frozen=True)
class CalendarUse:
    calendar: Calendar
    tally: Tally


@dataclass(frozen=True)
class ResourceUse:
    resource: Resource
    tally: Tally
    available_minutes: int | None
    """Nulo si el recurso está inactivo: ya no tiene horario de atención que medir."""

    @property
    def occupancy(self) -> float | None:
        return occupancy(self.tally.booked_minutes, self.available_minutes)


@dataclass(frozen=True)
class Period:
    """Los totales de un período y el uso de cada calendario y recurso."""

    first: date
    last: date
    totals: Tally
    calendars: Sequence[CalendarUse]
    resources: Sequence[ResourceUse]

    @property
    def occupancy(self) -> float | None:
        return _joint_occupancy(self.resources)


def _joint_occupancy(resources: Sequence[ResourceUse]) -> float | None:
    measured = [item for item in resources if item.available_minutes is not None]
    return occupancy(
        sum(item.tally.booked_minutes for item in measured),
        sum(item.available_minutes or 0 for item in measured),
    )


@dataclass(frozen=True)
class Report:
    current: Period
    previous: Period
    days: Mapping[date, Tally]
    """Solo los días con reservas."""
    hours: Sequence[tuple[int, int, int]]
    """Día de la semana, hora local del recurso y cantidad, sin las canceladas."""


@dataclass(frozen=True)
class Dashboard:
    today: date
    totals: Tally
    waiting: int
    in_service: int
    resources: Sequence[ResourceUse]
    upcoming: Sequence[Booking]
    days: Sequence[tuple[date, int]]
    unclosed_since: date
    unclosed: int

    @property
    def occupancy(self) -> float | None:
        return _joint_occupancy(self.resources)


@dataclass(frozen=True)
class Details:
    """Las reservas de un reporte, para un archivo. `fields` son los datos de sus formularios."""

    bookings: Sequence[Any]
    fields: Sequence[CalendarField]


def _between(first: date, last: date, company: ZoneInfo) -> tuple[Any, Any]:
    return (
        Booking.start_at >= limit_instant(first, 0, company),
        Booking.start_at < limit_instant(last, 1440, company),
    )


def _filtered[*Ts](query: Select[*Ts], search: ReportFilter, company: ZoneInfo) -> Select[*Ts]:
    query = query.where(*_between(search.first, search.last, company))
    if search.calendar_id is not None:
        query = query.where(Booking.calendar_id == search.calendar_id)
    if search.resource_id is not None:
        query = query.where(Booking.resource_id == search.resource_id)
    return query


def _minutes(start: Any, end: Any) -> Any:
    return func.sum(func.extract("epoch", end - start) / 60)


@dataclass(frozen=True)
class ReportService:
    sessions: SessionFactory
    clock: Clock

    def report(self, search: ReportFilter) -> Report:
        _require_range(search)
        first, last = previous_period(search.first, search.last)
        before = ReportFilter(first, last, search.calendar_id, search.resource_id)
        with self.sessions() as db:
            company = _company_zone(db)
            return Report(
                current=self._period(db, search, company),
                previous=self._period(db, before, company),
                days=self._days(db, search, company),
                hours=self._hours(db, search, company),
            )

    def details(self, actor: Actor, search: ReportFilter) -> Details:
        """Todas las del período. Deja registro de quién exportó, sin los datos (docs/04 §6)."""
        _require_range(search)
        with self.sessions() as db:
            company = _company_zone(db)
            count = _filtered(select(func.count(Booking.id)), search, company)
            if (total := db.scalar(count) or 0) > MAX_EXPORT_ROWS:
                raise AppError(
                    422, "REPORT_TOO_LARGE", f"Hay {total} reservas: exporte un período más corto"
                )
            query = (
                select(
                    Booking.start_at,
                    Booking.end_at,
                    Booking.status,
                    Booking.subject,
                    Booking.calendar_id,
                    Calendar.name.label("calendar"),
                    Resource.name.label("resource"),
                    Resource.location,
                    func.coalesce(Resource.timezone, company.key).label("timezone"),
                    Booking.arrived_at,
                    Booking.service_started_at,
                    User.full_name.label("requested_by"),
                    Booking.extra_data,
                )
                .join(Calendar, Calendar.id == Booking.calendar_id)
                .join(Resource, Resource.id == Booking.resource_id)
                .join(User, User.id == Booking.requested_by_user_id)
                .order_by(Booking.start_at, Booking.id)
            )
            bookings: Sequence[Any] = db.execute(_filtered(query, search, company)).all()
            fields = db.scalars(
                select(CalendarField)
                .join(Calendar, Calendar.id == CalendarField.calendar_id)
                .where(CalendarField.calendar_id.in_({item.calendar_id for item in bookings}))
                .order_by(func.lower(Calendar.name), Calendar.id, CalendarField.position)
            ).all()
        logger.info("report_exported", extra={"user_id": str(actor.id), "rows": len(bookings)})
        return Details(bookings, fields)

    def scope(self, search: ReportFilter) -> list[tuple[str, str]]:
        """Con qué se filtró, con sus nombres."""
        with self.sessions() as db:
            calendar = search.calendar_id and db.get(Calendar, search.calendar_id)
            resource = search.resource_id and db.get(Resource, search.resource_id)
            place = resource and " · ".join(filter(None, (resource.name, resource.location)))
        return [
            ("Calendario", calendar.name if calendar else "Todos"),
            ("Recurso", place or "Todos"),
        ]

    def _period(self, db: Session, search: ReportFilter, company: ZoneInfo) -> Period:
        now = self.clock()
        waited = Booking.service_started_at - Booking.arrived_at
        query = _filtered(
            select(
                Booking.calendar_id,
                Booking.resource_id,
                Booking.status,
                func.count().label("total"),
                _minutes(Booking.start_at, Booking.end_at).label("minutes"),
                func.count()
                .filter(Booking.status == BookingStatus.CONFIRMED, Booking.end_at < now)
                .label("unclosed"),
                func.count(waited).label("waited"),
                func.coalesce(_minutes(Booking.arrived_at, Booking.service_started_at), 0).label(
                    "wait"
                ),
            ),
            search,
            company,
        ).group_by(Booking.calendar_id, Booking.resource_id, Booking.status)
        totals = Tally()
        by_calendar: dict[uuid.UUID, Tally] = {}
        by_resource: dict[uuid.UUID, Tally] = {}
        for row in db.execute(query):
            tally = tally_of(
                BookingStatus(row.status),
                row.total,
                round(row.minutes),
                row.unclosed,
                row.waited,
                float(row.wait),
            )
            totals.add(tally)
            by_calendar.setdefault(row.calendar_id, Tally()).add(tally)
            by_resource.setdefault(row.resource_id, Tally()).add(tally)
        calendars = db.scalars(select(Calendar).where(Calendar.id.in_(by_calendar)))
        return Period(
            first=search.first,
            last=search.last,
            totals=totals,
            calendars=sorted(
                (CalendarUse(item, by_calendar[item.id]) for item in calendars),
                key=lambda use: (-use.tally.total, use.calendar.name.casefold()),
            ),
            resources=_resources(db, search, by_resource, company),
        )

    def _days(self, db: Session, search: ReportFilter, company: ZoneInfo) -> dict[date, Tally]:
        day = cast(func.timezone(company.key, Booking.start_at), Date)
        query = _filtered(
            select(day.label("day"), Booking.status, func.count().label("total")), search, company
        )
        days: dict[date, Tally] = {}
        for row in db.execute(query.group_by(day, Booking.status).order_by(day)):
            setattr(days.setdefault(row.day, Tally()), row.status, row.total)
        return days

    def _hours(
        self, db: Session, search: ReportFilter, company: ZoneInfo
    ) -> Sequence[tuple[int, int, int]]:
        # La demanda se lee en la hora del lugar donde se atiende.
        zone = func.coalesce(Resource.timezone, company.key)
        local = func.timezone(zone, Booking.start_at)
        weekday, hour = func.extract("isodow", local), func.extract("hour", local)
        query = _filtered(
            select(weekday, hour, func.count())
            .select_from(Booking)
            .join(Resource, Resource.id == Booking.resource_id)
            .where(Booking.status != BookingStatus.CANCELLED),
            search,
            company,
        )
        rows = db.execute(query.group_by(weekday, hour).order_by(weekday, hour))
        return [(int(day), int(start), count) for day, start, count in rows]


@dataclass(frozen=True)
class DashboardService:
    sessions: SessionFactory
    clock: Clock

    def today(self, actor: Actor) -> Dashboard:
        """Lo que importa al comenzar el día, para quien ve todas las reservas."""
        now = self.clock()
        with self.sessions() as db:
            company = _company_zone(db)
            today = now.astimezone(company).date()
            totals, waiting, in_service = Tally(), 0, 0
            by_resource: dict[uuid.UUID, Tally] = {}
            rows = db.execute(
                select(
                    Booking.resource_id,
                    Booking.status,
                    Booking.start_at,
                    Booking.end_at,
                    Booking.arrived_at,
                    Booking.service_started_at,
                ).where(*_between(today, today, company))
            )
            for row in rows:
                minutes = round((row.end_at - row.start_at).total_seconds() / 60)
                tally = tally_of(BookingStatus(row.status), 1, minutes, 0, 0, 0)
                totals.add(tally)
                by_resource.setdefault(row.resource_id, Tally()).add(tally)
                if row.status == BookingStatus.CONFIRMED and row.arrived_at:
                    in_service += row.service_started_at is not None
                    waiting += row.service_started_at is None
            resources = _resources(db, ReportFilter(today, today), by_resource, company)
            since = today - timedelta(days=DAYS_BACK)
            unclosed = select(func.count(Booking.id)).where(
                Booking.status == BookingStatus.CONFIRMED,
                *_between(since, today - ONE_DAY, company),
            )
            upcoming = (
                visible_bookings(actor)
                .where(Booking.status == BookingStatus.CONFIRMED, Booking.end_at > now)
                .order_by(Booking.start_at, Booking.id)
                .limit(UPCOMING)
            )
            return Dashboard(
                today=today,
                totals=totals,
                waiting=waiting,
                in_service=in_service,
                # Los que hoy no atienden no dicen nada del día.
                resources=[item for item in resources if item.available_minutes],
                upcoming=db.scalars(upcoming).all(),
                days=self._ahead(db, today, company),
                unclosed_since=since,
                unclosed=db.scalar(unclosed) or 0,
            )

    def _ahead(self, db: Session, today: date, company: ZoneInfo) -> list[tuple[date, int]]:
        day = cast(func.timezone(company.key, Booking.start_at), Date)
        days = [today + timedelta(days=offset) for offset in range(DAYS_AHEAD)]
        query = (
            select(day, func.count())
            .where(Booking.status != BookingStatus.CANCELLED, *_between(days[0], days[-1], company))
            .group_by(day)
        )
        found = {item: count for item, count in db.execute(query)}
        return [(item, found.get(item, 0)) for item in days]


def _require_range(search: ReportFilter) -> None:
    if not 0 <= (search.last - search.first).days < MAX_REPORT_DAYS:
        raise AppError(422, "VALIDATION_ERROR", f"Pida de 1 a {MAX_REPORT_DAYS} días")


def _company_zone(db: Session) -> ZoneInfo:
    return ZoneInfo(db.get_one(CompanySettings, 1).timezone)


def _resources(
    db: Session, search: ReportFilter, tallies: Mapping[uuid.UUID, Tally], company: ZoneInfo
) -> list[ResourceUse]:
    """Los activos que corresponden al filtro, y los inactivos que tuvieron reservas."""
    wanted: ColumnElement[bool] = Resource.is_active.is_(True)
    if search.calendar_id is not None:
        calendar = db.get(Calendar, search.calendar_id)
        wanted = wanted & Resource.id.in_(calendar.resource_ids if calendar else ())
    query = select(Resource).where(wanted | Resource.id.in_(tallies))
    if search.resource_id is not None:
        query = query.where(Resource.id == search.resource_id)
    resources = db.scalars(query).all()
    blocks = load_blocks(db, {item.id for item in resources}, search.first, search.last)
    agenda = Agenda(company.key, blocks, busy={})
    uses = [
        ResourceUse(
            item,
            tallies.get(item.id, Tally()),
            available_minutes(weekly_windows(item), agenda.blocked(item), search.first, search.last)
            if item.is_active
            else None,
        )
        for item in resources
    ]
    return sorted(
        uses,
        key=lambda use: (
            -(use.occupancy or 0),
            (use.resource.location or "").casefold(),
            use.resource.name.casefold(),
        ),
    )
