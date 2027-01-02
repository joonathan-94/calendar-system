"""Crear, cambiar, atender y cerrar reservas (RF-11, RF-13 a RF-16, RF-24)."""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import Clock, SessionFactory, run_transaction
from app.core.errors import AppError
from app.modules.availability.affected import affected_bookings
from app.modules.availability.slot_search import require_slot
from app.modules.availability.slots import limit_instant
from app.modules.bookings.domain import (
    BookingStatus,
    EventType,
    ExtraData,
    FieldValue,
    FormField,
    InvalidForm,
    Progress,
    Step,
    available_steps,
    change_closes_at,
    validate_form,
)
from app.modules.bookings.infrastructure import (
    Booking,
    BookingEvent,
    get_visible,
    mentions,
    require_visible,
    visible_bookings,
)
from app.modules.catalog.domain import FieldType
from app.modules.catalog.infrastructure import Calendar, CalendarField, Resource
from app.modules.identity.domain import Actor, Permission
from app.modules.settings.infrastructure import CompanySettings

MAX_LIST_DAYS = 62
# Buscar por texto devuelve pocas: se permite un rango más amplio.
MAX_SEARCH_DAYS = 366
SentForm = Mapping[str, FieldValue | None]


@dataclass(frozen=True)
class BookingFilter:
    first: date
    last: date
    """Fechas inclusive, en la zona horaria de la empresa."""
    status: BookingStatus | None
    limit: int
    offset: int
    text: str | None = None


@dataclass(frozen=True)
class NewBooking:
    calendar_id: uuid.UUID
    resource_id: uuid.UUID
    start_at: datetime
    blocks: int
    subject: str
    extra_data: SentForm


@dataclass(frozen=True)
class BookingChanges:
    """Lo que no se envía queda en None y no cambia."""

    version: int
    resource_id: uuid.UUID | None = None
    start_at: datetime | None = None
    blocks: int | None = None
    subject: str | None = None
    extra_data: SentForm | None = None


@dataclass(frozen=True)
class BookingService:
    sessions: SessionFactory
    clock: Clock

    def list(self, actor: Actor, search: BookingFilter) -> tuple[Sequence[Booking], int]:
        words = (search.text or "").split()
        limit = MAX_SEARCH_DAYS if words else MAX_LIST_DAYS
        if not 0 <= (search.last - search.first).days < limit:
            raise AppError(422, "VALIDATION_ERROR", f"Pida de 1 a {limit} días")
        with self.sessions() as db:
            timezone = ZoneInfo(db.get_one(CompanySettings, 1).timezone)
            query = visible_bookings(actor).where(
                Booking.start_at >= limit_instant(search.first, 0, timezone),
                Booking.start_at < limit_instant(search.last, 1440, timezone),
            )
            if search.status is not None:
                query = query.where(Booking.status == search.status)
            query = query.where(*(mentions(word) for word in words))
            ids = query.with_only_columns(Booking.id).subquery()
            total = db.scalar(select(func.count()).select_from(ids)) or 0
            page = query.order_by(Booking.start_at, Booking.id)
            return db.scalars(page.limit(search.limit).offset(search.offset)).all(), total

    def affected(self, actor: Actor, limit: int, offset: int) -> tuple[Sequence[Booking], int]:
        """Próximas confirmadas que quedaron fuera de disponibilidad: hay que moverlas (DR-36)."""
        with self.sessions() as db:
            ids = affected_bookings(db, self.clock())
            query = visible_bookings(actor).where(Booking.id.in_(ids))
            page = query.order_by(Booking.start_at, Booking.id).limit(limit).offset(offset)
            return db.scalars(page).all(), len(ids)

    def get(self, actor: Actor, booking_id: uuid.UUID) -> Booking:
        with self.sessions() as db:
            return get_visible(db, booking_id, actor)

    def events(self, actor: Actor, booking_id: uuid.UUID) -> Sequence[BookingEvent]:
        with self.sessions() as db:
            require_visible(db, booking_id, actor)
            query = (
                select(BookingEvent)
                .where(BookingEvent.booking_id == booking_id)
                .options(joinedload(BookingEvent.actor))
            )
            return db.scalars(query.order_by(BookingEvent.occurred_at, BookingEvent.id)).all()

    def create(self, actor: Actor, data: NewBooking) -> Booking:
        def work(db: Session) -> Booking:
            now = self.clock()
            calendar = _share(db, Calendar, data.calendar_id)
            resource = _share(db, Resource, data.resource_id)
            require_slot(db, calendar, resource, data.start_at, data.blocks, now, actor)
            booking = Booking(
                calendar_id=calendar.id,
                resource_id=resource.id,
                requested_by_user_id=actor.id,
                subject=data.subject,
                extra_data=_validated(db, calendar.id, data.extra_data),
                status=BookingStatus.CONFIRMED,
                version=1,
            )
            _place(booking, calendar, data.start_at, data.blocks)
            db.add(booking)
            # La restricción de exclusión decide aquí si otra reserva llegó antes.
            db.flush()
            _record(db, booking, actor, EventType.CREATED, now)
            return get_visible(db, booking.id, actor)

        return run_transaction(self.sessions, work)

    def change(self, actor: Actor, booking_id: uuid.UUID, changes: BookingChanges) -> Booking:
        def work(db: Session) -> Booking:
            now = self.clock()
            seen = get_visible(db, booking_id, actor)
            # Orden fijo de bloqueo: calendario, recursos por id y reserva (docs/07 §4).
            calendar = _share(db, Calendar, seen.calendar_id)
            wanted = changes.resource_id or seen.resource_id
            resources = {
                key: _share(db, Resource, key) for key in sorted({seen.resource_id, wanted})
            }
            booking = _require_current(
                get_visible(db, booking_id, actor, lock=True), changes.version
            )

            previous: dict[str, object] = {}
            start = changes.start_at or booking.start_at
            blocks = changes.blocks or booking.blocks
            moved = (start, blocks, wanted) != (
                booking.start_at,
                booking.blocks,
                booking.resource_id,
            )
            if moved:
                _require_not_started(booking)
            outside = moved and _outside_window(booking, calendar, actor, now)
            if moved:
                require_slot(
                    db, calendar, resources[wanted], start, blocks, now, actor, ignored=booking.id
                )
                previous |= {
                    "start_at": booking.start_at.astimezone(UTC).isoformat(),
                    "end_at": booking.end_at.astimezone(UTC).isoformat(),
                    "blocks": booking.blocks,
                    "resource_id": str(booking.resource_id),
                }
                if booking.arrived_at is not None:
                    previous["arrived_at"] = booking.arrived_at.astimezone(UTC).isoformat()
                    booking.arrived_at = None
                booking.resource_id = wanted
                _place(booking, calendar, start, blocks)
            if changes.subject is not None and changes.subject != booking.subject:
                previous["subject"] = booking.subject
                booking.subject = changes.subject
            if changes.extra_data is not None:
                extra = _validated(db, calendar.id, changes.extra_data, booking.extra_data)
                if extra != booking.extra_data:
                    previous["extra_data"] = booking.extra_data
                    booking.extra_data = extra
            if not previous:
                return booking
            booking.version += 1
            db.flush()
            kind = EventType.RESCHEDULED if moved else EventType.UPDATED
            _record(db, booking, actor, kind, now, previous, outside_window=outside)
            return get_visible(db, booking_id, actor)

        return run_transaction(self.sessions, work)

    def cancel(
        self, actor: Actor, booking_id: uuid.UUID, version: int, reason: str | None
    ) -> Booking:
        def work(db: Session) -> Booking:
            now = self.clock()
            booking = _require_current(get_visible(db, booking_id, actor, lock=True), version)
            _require_not_started(booking)
            outside = _outside_window(booking, booking.calendar, actor, now)
            booking.status = BookingStatus.CANCELLED
            booking.version += 1
            _record(
                db,
                booking,
                actor,
                EventType.CANCELLED,
                now,
                {"status": BookingStatus.CONFIRMED},
                reason=reason,
                outside_window=outside,
            )
            return booking

        return run_transaction(self.sessions, work)

    def steps(self, actor: Actor, booking: Booking, company_timezone: str) -> Sequence[Step]:
        """Lo que la persona puede registrar ahora sobre la reserva."""
        confirmed = booking.status == BookingStatus.CONFIRMED
        if not confirmed or not actor.can(Permission.BOOKINGS_CLOSE):
            return []
        calendar = booking.calendar
        progress = Progress(
            booking.start_at,
            booking.arrived_at,
            booking.service_started_at,
            calendar.day_flow_enabled,
            calendar.allow_no_show,
        )
        timezone = ZoneInfo(booking.resource.timezone or company_timezone)
        return available_steps(progress, self.clock(), timezone)

    def register(self, actor: Actor, booking_id: uuid.UUID, version: int, step: Step) -> Booking:
        """Llegada, inicio, término o inasistencia, y deshacer el último avance (DR-21, DR-45)."""

        def work(db: Session) -> Booking:
            now = self.clock()
            booking = _require_current(get_visible(db, booking_id, actor, lock=True), version)
            if step not in self.steps(actor, booking, db.get_one(CompanySettings, 1).timezone):
                raise AppError(409, "BOOKING_INVALID_TRANSITION", "Ese paso no corresponde ahora")
            before = (booking.arrived_at, booking.service_started_at, booking.status)
            event = _advance(booking, step, now)
            after = (booking.arrived_at, booking.service_started_at, booking.status)
            names = ("arrived_at", "service_started_at", "status")
            previous = {
                name: old.astimezone(UTC).isoformat() if isinstance(old, datetime) else old
                for name, old, new in zip(names, before, after, strict=True)
                if old != new
            }
            booking.version += 1
            _record(db, booking, actor, event, now, previous)
            return booking

        return run_transaction(self.sessions, work)


def _advance(booking: Booking, step: Step, now: datetime) -> EventType:
    match step:
        case Step.ARRIVE:
            booking.arrived_at = now
            return EventType.ARRIVED
        case Step.START:
            booking.arrived_at = booking.arrived_at or now
            booking.service_started_at = now
            return EventType.STARTED
        case Step.COMPLETE:
            booking.status = BookingStatus.COMPLETED
            return EventType.COMPLETED
        case Step.NO_SHOW:
            booking.status = BookingStatus.NO_SHOW
            return EventType.NO_SHOW
        case Step.UNDO:
            # Un inicio que también registró la llegada se deshace completo.
            if booking.service_started_at in (None, booking.arrived_at):
                booking.arrived_at = None
            booking.service_started_at = None
            return EventType.STEP_UNDONE


def _share[T: (Calendar, Resource)](db: Session, model: type[T], item_id: uuid.UUID) -> T:
    """Impide que cambie la configuración mientras se valida; otras reservas no esperan."""
    item = db.get(model, item_id, with_for_update={"read": True})
    if item is None:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    return item


def _require_current(booking: Booking, version: int) -> Booking:
    if booking.version != version:
        raise AppError(409, "BOOKING_VERSION_CONFLICT", "La reserva cambió")
    if booking.status != BookingStatus.CONFIRMED:
        raise AppError(409, "BOOKING_INVALID_TRANSITION", "La reserva ya no está confirmada")
    return booking


def _require_not_started(booking: Booking) -> None:
    """Con la atención iniciada no se mueve ni se cancela (DR-45)."""
    if booking.service_started_at is not None:
        raise AppError(409, "BOOKING_INVALID_TRANSITION", "La atención ya comenzó")


def _outside_window(booking: Booking, calendar: Calendar, actor: Actor, now: datetime) -> bool:
    """Si es una excepción autorizada; sin permiso para ella, se rechaza (DR-23, DR-24)."""
    outside = now > change_closes_at(booking.start_at, calendar.change_window_minutes)
    if outside and not actor.can(Permission.BOOKINGS_OVERRIDE_WINDOW):
        raise AppError(409, "BOOKING_CHANGE_WINDOW_CLOSED", "Venció el plazo para cambiarla")
    return outside


def _place(booking: Booking, calendar: Calendar, start: datetime, blocks: int) -> None:
    booking.start_at = start
    booking.blocks = blocks
    booking.end_at = start + blocks * timedelta(minutes=calendar.block_minutes)
    booking.occupied_until = booking.end_at + timedelta(minutes=calendar.buffer_minutes)


def _validated(
    db: Session, calendar_id: uuid.UUID, sent: SentForm, previous: ExtraData | None = None
) -> ExtraData:
    rows = db.scalars(select(CalendarField).where(CalendarField.calendar_id == calendar_id))
    fields = [
        FormField(
            key=row.key,
            type=FieldType(row.type),
            required=row.required,
            is_active=row.is_active,
            options=[str(item["value"]) for item in row.options or [] if item["is_active"]],
        )
        for row in rows
    ]
    try:
        return validate_form(fields, sent, previous)
    except InvalidForm as error:
        errors = [
            {"field": f"extra_data.{key}", "message": message}
            for key, message in error.problems.items()
        ]
        raise AppError(
            422, "EXTRA_DATA_INVALID", "Hay datos del formulario no válidos", errors
        ) from None


def _record(
    db: Session,
    booking: Booking,
    actor: Actor,
    event_type: EventType,
    now: datetime,
    previous: Mapping[str, object] | None = None,
    *,
    reason: str | None = None,
    outside_window: bool = False,
) -> None:
    db.add(
        BookingEvent(
            booking_id=booking.id,
            actor_user_id=actor.id,
            event_type=event_type,
            previous_values=dict(previous or {}),
            reason=reason,
            outside_window=outside_window,
            occurred_at=now,
        )
    )
