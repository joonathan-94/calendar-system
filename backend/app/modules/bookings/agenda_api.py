import uuid
from datetime import datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from app.modules.availability.api import WindowOut
from app.modules.availability.blocks_api import BlockOut
from app.modules.availability.slots_api import Day
from app.modules.bookings.agenda import AgendaFilter, AgendaService
from app.modules.bookings.api import ActorDep, BookingsDep
from app.modules.bookings.domain import BookingStatus, FieldValue, Step
from app.modules.catalog.domain import FieldType
from app.modules.identity.api import SessionDep, require
from app.modules.identity.domain import Permission

router = APIRouter(
    prefix="/agenda",
    tags=["bookings"],
    dependencies=[Depends(require(Permission.BOOKINGS_READ_ALL))],
)


class AgendaResourceOut(BaseModel):
    """Con su horario semanal, para dibujar lo que está abierto."""

    id: uuid.UUID
    name: str
    location: str | None
    timezone: str
    windows: list[WindowOut]


class SummaryOut(BaseModel):
    label: str
    type: FieldType
    value: FieldValue


class AgendaBookingOut(BaseModel):
    """Los instantes llevan el offset de la zona del recurso."""

    id: uuid.UUID
    calendar_id: uuid.UUID
    calendar_name: str
    calendar_color: str
    resource_id: uuid.UUID
    subject: str
    start_at: datetime
    end_at: datetime
    status: BookingStatus
    version: int
    arrived_at: datetime | None
    service_started_at: datetime | None
    steps: list[Step]
    summary: list[SummaryOut] = Field(description="Campos marcados para la tarjeta")
    affected: bool = Field(description="Quedó fuera del horario o en un bloqueo (DR-36)")


class AgendaOut(BaseModel):
    """Sin las canceladas. Los recursos van por ubicación y nombre; las reservas, por hora."""

    resources: list[AgendaResourceOut]
    blocks: list[BlockOut]
    bookings: list[AgendaBookingOut]


def get_agenda(request: Request) -> AgendaService:
    service: AgendaService = request.app.state.agenda
    return service


@router.get("")
def read_agenda(
    service: Annotated[AgendaService, Depends(get_agenda)],
    bookings: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
    first: Annotated[Day, Query(alias="from", description="Fecha local de cada recurso")],
    last: Annotated[Day, Query(alias="to", description="Inclusive; hasta 7 días")],
    calendar_id: uuid.UUID | None = None,
    resource_id: uuid.UUID | None = None,
) -> AgendaOut:
    """Con `calendar_id`, incluye también lo que otros calendarios ocupan en sus recursos."""
    agenda = service.get(actor, AgendaFilter(first, last, calendar_id, resource_id))
    company = session.company.timezone
    zones = {item.id: ZoneInfo(item.timezone or company) for item in agenda.resources}

    def local(value: datetime | None, resource_id: uuid.UUID) -> datetime | None:
        return value and value.astimezone(zones[resource_id])

    return AgendaOut(
        resources=[
            AgendaResourceOut(
                id=item.id,
                name=item.name,
                location=item.location,
                timezone=item.timezone or company,
                windows=[WindowOut.model_validate(x, from_attributes=True) for x in item.rules],
            )
            for item in agenda.resources
        ],
        blocks=[BlockOut.model_validate(item, from_attributes=True) for item in agenda.blocks],
        bookings=[
            AgendaBookingOut(
                id=item.id,
                calendar_id=item.calendar_id,
                calendar_name=item.calendar.name,
                calendar_color=item.calendar.color,
                resource_id=item.resource_id,
                subject=item.subject,
                start_at=item.start_at.astimezone(zones[item.resource_id]),
                end_at=item.end_at.astimezone(zones[item.resource_id]),
                status=BookingStatus(item.status),
                version=item.version,
                arrived_at=local(item.arrived_at, item.resource_id),
                service_started_at=local(item.service_started_at, item.resource_id),
                steps=list(bookings.steps(actor, item, company)),
                summary=[
                    SummaryOut(label=x.label, type=FieldType(x.type), value=x.value)
                    for x in agenda.summary(item)
                ],
                affected=item.id in agenda.affected,
            )
            for item in agenda.bookings
        ],
    )
