import uuid
from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints

from app.modules.availability.slots_api import Day
from app.modules.bookings.application import (
    BookingChanges,
    BookingFilter,
    BookingService,
    NewBooking,
)
from app.modules.bookings.calendar_file import CalendarEntry, build_ics
from app.modules.bookings.domain import (
    BookingStatus,
    EventType,
    FieldValue,
    Step,
    change_closes_at,
)
from app.modules.bookings.infrastructure import Booking
from app.modules.identity.api import SessionDep, StrictModel, actor_of, require, require_csrf
from app.modules.identity.domain import Actor, Permission

# Leer y cambiar lo propio es el mínimo; el servicio amplía según los permisos.
router = APIRouter(
    prefix="/bookings",
    tags=["bookings"],
    dependencies=[Depends(require(Permission.BOOKINGS_READ_OWN))],
)
CHANGE = [Depends(require(Permission.BOOKINGS_CHANGE_OWN)), Depends(require_csrf)]

NO_CONTROL = r"^[^\x00-\x1f\x7f]*$"
Subject = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=120, pattern=NO_CONTROL),
]
Reason = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=160, pattern=NO_CONTROL)
]
SearchText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=120, pattern=NO_CONTROL)
]
# Acota los instantes para que la aritmética nunca se salga del calendario.
Instant = Annotated[
    AwareDatetime,
    Field(ge=datetime(2000, 1, 1, tzinfo=UTC), le=datetime(2100, 12, 31, tzinfo=UTC)),
]
Blocks = Annotated[int, Field(ge=1, le=12)]
Version = Annotated[int, Field(ge=1, description="La versión que la persona vio (DR-39)")]
Form = Annotated[
    dict[str, FieldValue | None],
    Field(max_length=50, description="Valores de los campos vigentes, por `key`"),
]


class BookingIn(StrictModel):
    calendar_id: uuid.UUID
    resource_id: uuid.UUID
    start_at: Instant
    blocks: Blocks
    subject: Subject
    extra_data: Form = {}


class BookingChangesIn(StrictModel):
    """Solo cambia lo enviado. `extra_data` reemplaza el formulario vigente completo."""

    version: Version
    resource_id: uuid.UUID | None = None
    start_at: Instant | None = None
    blocks: Blocks | None = None
    subject: Subject | None = None
    extra_data: Form | None = None


class StepIn(StrictModel):
    version: Version


class CancelIn(StepIn):
    reason: Reason | None = None


class BookingOut(BaseModel):
    """Los instantes llevan el offset de la zona del recurso."""

    id: uuid.UUID
    calendar_id: uuid.UUID
    calendar_name: str
    calendar_color: str
    subject_label: str | None
    resource_id: uuid.UUID
    resource_name: str
    resource_location: str | None
    timezone: str
    subject: str
    start_at: datetime
    end_at: datetime
    blocks: int
    status: BookingStatus
    version: int
    extra_data: dict[str, FieldValue]
    requested_by: str
    arrived_at: datetime | None
    service_started_at: datetime | None
    steps: list[Step] = Field(description="Lo que la persona puede registrar ahora (DR-45)")
    change_closes_at: datetime = Field(
        description="Después, solo cambia o cancela quien tiene `bookings.override_window`"
    )


class BookingListOut(BaseModel):
    items: list[BookingOut]
    total: int


class EventOut(BaseModel):
    event_type: EventType
    actor_name: str
    occurred_at: datetime
    previous_values: dict[str, object]
    reason: str | None
    outside_window: bool


class EventListOut(BaseModel):
    items: list[EventOut]


def get_bookings(request: Request) -> BookingService:
    service: BookingService = request.app.state.bookings
    return service


def get_actor(session: SessionDep) -> Actor:
    return actor_of(session)


BookingsDep = Annotated[BookingService, Depends(get_bookings)]
ActorDep = Annotated[Actor, Depends(get_actor)]


def _output(booking: Booking, session: SessionDep, service: BookingService) -> BookingOut:
    calendar, resource = booking.calendar, booking.resource
    timezone = resource.timezone or session.company.timezone
    zone = ZoneInfo(timezone)
    arrived, started = booking.arrived_at, booking.service_started_at
    return BookingOut(
        id=booking.id,
        calendar_id=calendar.id,
        calendar_name=calendar.name,
        calendar_color=calendar.color,
        subject_label=calendar.subject_label,
        resource_id=resource.id,
        resource_name=resource.name,
        resource_location=resource.location,
        timezone=timezone,
        subject=booking.subject,
        start_at=booking.start_at.astimezone(zone),
        end_at=booking.end_at.astimezone(zone),
        blocks=booking.blocks,
        status=BookingStatus(booking.status),
        version=booking.version,
        extra_data=booking.extra_data,
        requested_by=booking.requested_by.full_name,
        arrived_at=arrived and arrived.astimezone(zone),
        service_started_at=started and started.astimezone(zone),
        steps=list(service.steps(actor_of(session), booking, session.company.timezone)),
        change_closes_at=change_closes_at(
            booking.start_at, calendar.change_window_minutes
        ).astimezone(zone),
    )


@router.get("")
def list_bookings(
    service: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
    first: Annotated[Day, Query(alias="from", description="Fecha en la zona de la empresa")],
    last: Annotated[Day, Query(alias="to", description="Inclusive; hasta 62 días")],
    status: BookingStatus | None = None,
    text: Annotated[
        SearchText | None,
        Query(alias="q", description="Cliente o asunto y formulario; permite hasta 366 días"),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> BookingListOut:
    items, total = service.list(actor, BookingFilter(first, last, status, limit, offset, text))
    return BookingListOut(items=[_output(item, session, service) for item in items], total=total)


@router.get("/affected", dependencies=[Depends(require(Permission.BOOKINGS_READ_ALL))])
def list_affected(
    service: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> BookingListOut:
    """Próximas confirmadas que quedaron fuera del horario o en un bloqueo (DR-36)."""
    items, total = service.affected(actor, limit, offset)
    return BookingListOut(items=[_output(item, session, service) for item in items], total=total)


@router.post(
    "",
    status_code=201,
    dependencies=[Depends(require(Permission.BOOKINGS_CREATE)), Depends(require_csrf)],
)
def create_booking(
    data: BookingIn, service: BookingsDep, actor: ActorDep, session: SessionDep
) -> BookingOut:
    return _output(service.create(actor, NewBooking(**data.model_dump())), session, service)


@router.get("/{booking_id}")
def read_booking(
    booking_id: uuid.UUID, service: BookingsDep, actor: ActorDep, session: SessionDep
) -> BookingOut:
    return _output(service.get(actor, booking_id), session, service)


@router.patch("/{booking_id}", dependencies=CHANGE)
def change_booking(
    booking_id: uuid.UUID,
    data: BookingChangesIn,
    service: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
) -> BookingOut:
    changes = BookingChanges(**data.model_dump())
    return _output(service.change(actor, booking_id, changes), session, service)


@router.post("/{booking_id}/cancel", dependencies=CHANGE)
def cancel_booking(
    booking_id: uuid.UUID,
    data: CancelIn,
    service: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
) -> BookingOut:
    booking = service.cancel(actor, booking_id, data.version, data.reason or None)
    return _output(booking, session, service)


@router.get("/{booking_id}/events", dependencies=[Depends(require(Permission.BOOKINGS_HISTORY))])
def list_events(booking_id: uuid.UUID, service: BookingsDep, actor: ActorDep) -> EventListOut:
    return EventListOut(
        items=[
            EventOut(
                event_type=EventType(event.event_type),
                actor_name=event.actor.full_name,
                occurred_at=event.occurred_at,
                previous_values=event.previous_values,
                reason=event.reason,
                outside_window=event.outside_window,
            )
            for event in service.events(actor, booking_id)
        ]
    )


@router.get(
    "/{booking_id}/calendar.ics",
    response_class=Response,
    responses={200: {"content": {"text/calendar": {}}}},
)
def download_calendar_file(
    booking_id: uuid.UUID, service: BookingsDep, actor: ActorDep, session: SessionDep
) -> Response:
    booking = service.get(actor, booking_id)
    resource = booking.resource
    entry = CalendarEntry(
        id=booking.id,
        version=booking.version,
        company=session.company.name,
        subject=booking.subject,
        place=" · ".join(filter(None, (resource.name, resource.location))),
        start_at=booking.start_at,
        end_at=booking.end_at,
        cancelled=booking.status == BookingStatus.CANCELLED,
    )
    return Response(
        build_ics(entry, service.clock()),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="reserva.ics"'},
    )


# Va al final: `/cancel` tiene su propia ruta, con motivo.
@router.post(
    "/{booking_id}/{step}",
    dependencies=[Depends(require(Permission.BOOKINGS_CLOSE)), Depends(require_csrf)],
)
def register_step(
    booking_id: uuid.UUID,
    step: Step,
    data: StepIn,
    service: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
) -> BookingOut:
    """Registra la llegada, el inicio, el término o la inasistencia, o deshace el avance."""
    return _output(service.register(actor, booking_id, data.version, step), session, service)
