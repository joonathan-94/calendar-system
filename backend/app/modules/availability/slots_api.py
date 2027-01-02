import uuid
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from app.modules.availability.slot_search import SlotRequest, SlotService
from app.modules.identity.api import SessionDep, actor_of, require
from app.modules.identity.domain import Permission

router = APIRouter(
    prefix="/calendars/{calendar_id}",
    tags=["slots"],
    dependencies=[Depends(require(Permission.SLOTS_READ))],
)

# Acota las fechas para que la aritmética nunca se salga del calendario.
Day = Annotated[date, Field(ge=date(2000, 1, 1), le=date(2100, 12, 31))]


class SlotOut(BaseModel):
    resource_id: uuid.UUID
    timezone: str
    start_at: datetime
    end_at: datetime


class SlotListOut(BaseModel):
    """Ordenados por hora de inicio y luego por nombre del recurso."""

    items: list[SlotOut]


def get_slots(request: Request) -> SlotService:
    service: SlotService = request.app.state.slots
    return service


def slot_request(
    calendar_id: uuid.UUID,
    session: SessionDep,
    blocks: Annotated[int, Query(ge=1, le=12)] = 1,
    resource_id: uuid.UUID | None = None,
    booking_id: Annotated[
        uuid.UUID | None,
        Query(description="Reserva que se reprograma: su horario cuenta como libre"),
    ] = None,
) -> SlotRequest:
    return SlotRequest(calendar_id, blocks, resource_id, actor_of(session), booking_id)


SlotsDep = Annotated[SlotService, Depends(get_slots)]
RequestDep = Annotated[SlotRequest, Depends(slot_request)]


@router.get("/slots")
def list_slots(
    service: SlotsDep,
    request: RequestDep,
    first: Annotated[Day, Query(alias="from", description="Fecha local del recurso")],
    last: Annotated[Day, Query(alias="to", description="Inclusive; hasta 31 días")],
) -> SlotListOut:
    return SlotListOut(
        items=[
            SlotOut.model_validate(slot, from_attributes=True)
            for slot in service.between(request, first, last)
        ]
    )


@router.get("/next-slots")
def list_next_slots(
    service: SlotsDep,
    request: RequestDep,
    first: Annotated[Day | None, Query(alias="from")] = None,
) -> SlotListOut:
    return SlotListOut(
        items=[
            SlotOut.model_validate(slot, from_attributes=True)
            for slot in service.upcoming(request, first)
        ]
    )
