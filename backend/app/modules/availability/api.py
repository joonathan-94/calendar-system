import uuid
from collections.abc import Sequence
from typing import Annotated, Self

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field, model_validator

from app.modules.availability.application import AvailabilityService
from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.infrastructure import AvailabilityRule
from app.modules.identity.api import AffectedOut, StrictModel, require, require_csrf
from app.modules.identity.domain import Permission

router = APIRouter(prefix="/resources/{resource_id}/availability", tags=["availability"])


class WindowIn(StrictModel):
    weekday: Annotated[int, Field(ge=1, le=7, description="1 es lunes y 7, domingo")]
    start_minute: Annotated[int, Field(ge=0, le=1439)]
    end_minute: Annotated[int, Field(ge=1, le=1440)]

    @model_validator(mode="after")
    def ends_after_start(self) -> Self:
        if self.end_minute <= self.start_minute:
            raise ValueError("El término debe ser posterior al inicio")
        return self


class WindowOut(BaseModel):
    weekday: int
    start_minute: int
    end_minute: int


class AvailabilityIn(StrictModel):
    windows: Annotated[list[WindowIn], Field(max_length=100)]


class AvailabilityOut(BaseModel):
    """Semana completa en la hora local del recurso."""

    windows: list[WindowOut]


class AvailabilitySavedOut(AvailabilityOut, AffectedOut):
    pass


def get_availability(request: Request) -> AvailabilityService:
    service: AvailabilityService = request.app.state.availability
    return service


ServiceDep = Annotated[AvailabilityService, Depends(get_availability)]


def _windows(rules: Sequence[AvailabilityRule]) -> list[WindowOut]:
    return [WindowOut.model_validate(rule, from_attributes=True) for rule in rules]


@router.get("", dependencies=[Depends(require(Permission.CATALOG_READ))])
def read_availability(resource_id: uuid.UUID, service: ServiceDep) -> AvailabilityOut:
    return AvailabilityOut(windows=_windows(service.get(resource_id)))


@router.put(
    "", dependencies=[Depends(require(Permission.AVAILABILITY_MANAGE)), Depends(require_csrf)]
)
def replace_availability(
    resource_id: uuid.UUID, data: AvailabilityIn, service: ServiceDep
) -> AvailabilitySavedOut:
    windows = [WeeklyWindow(**window.model_dump()) for window in data.windows]
    rules, affected = service.replace(resource_id, windows)
    return AvailabilitySavedOut(windows=_windows(rules), affected=affected)
