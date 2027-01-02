import uuid
from datetime import date
from typing import Annotated, Self

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field, StringConstraints, model_validator

from app.modules.availability.blocks import BlockService
from app.modules.availability.slots import BlockedDays
from app.modules.availability.slots_api import Day
from app.modules.identity.api import AffectedOut, SessionDep, StrictModel, require, require_csrf
from app.modules.identity.domain import Permission

router = APIRouter(prefix="/availability-blocks", tags=["availability"])
MANAGE = [Depends(require(Permission.AVAILABILITY_MANAGE)), Depends(require_csrf)]


class BlockIn(StrictModel):
    """Sin minutos, abarca días completos. Con minutos, la misma franja en cada día."""

    resource_ids: Annotated[set[uuid.UUID], Field(min_length=1, max_length=500)] | None = Field(
        description="Un bloqueo por recurso; nulo: toda la empresa"
    )
    starts_on: Day
    ends_on: Day
    start_minute: Annotated[int, Field(ge=0, le=1439)] | None = None
    end_minute: Annotated[int, Field(ge=1, le=1440)] | None = None
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] | None = None

    @model_validator(mode="after")
    def coherent(self) -> Self:
        if self.ends_on < self.starts_on:
            raise ValueError("La fecha de término es anterior al inicio")
        if (self.start_minute is None) != (self.end_minute is None):
            raise ValueError("Indique ambas horas o ninguna")
        if (
            self.start_minute is not None
            and self.end_minute is not None
            and self.end_minute <= self.start_minute
        ):
            raise ValueError("El término debe ser posterior al inicio")
        return self


class BlockOut(BaseModel):
    id: uuid.UUID
    resource_id: uuid.UUID | None
    starts_on: date
    ends_on: date
    start_minute: int | None
    end_minute: int | None
    reason: str | None


class BlockListOut(BaseModel):
    items: list[BlockOut]
    total: int


class BlocksCreatedOut(BlockListOut, AffectedOut):
    pass


def get_blocks(request: Request) -> BlockService:
    service: BlockService = request.app.state.blocks
    return service


BlocksDep = Annotated[BlockService, Depends(get_blocks)]


# El motivo puede ser sensible: no lo lee quien solo solicita reservas (docs/04).
@router.get("", dependencies=[Depends(require(Permission.BOOKINGS_READ_ALL))])
def list_blocks(
    service: BlocksDep,
    first: Annotated[Day | None, Query(alias="from")] = None,
    last: Annotated[Day | None, Query(alias="to")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> BlockListOut:
    items, total = service.list(first, last, limit, offset)
    return BlockListOut(
        items=[BlockOut.model_validate(item, from_attributes=True) for item in items], total=total
    )


@router.post("", status_code=201, dependencies=MANAGE)
def create_blocks(data: BlockIn, session: SessionDep, service: BlocksDep) -> BlocksCreatedOut:
    days = BlockedDays(data.starts_on, data.ends_on, data.start_minute, data.end_minute)
    items, affected = service.create(days, data.reason or None, data.resource_ids, session.user.id)
    return BlocksCreatedOut(
        items=[BlockOut.model_validate(item, from_attributes=True) for item in items],
        total=len(items),
        affected=affected,
    )


@router.delete("/{block_id}", status_code=204, dependencies=MANAGE)
def delete_block(block_id: uuid.UUID, service: BlocksDep) -> None:
    service.delete(block_id)
