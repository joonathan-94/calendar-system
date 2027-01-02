import uuid
from typing import Annotated, Self

from fastapi import APIRouter, Depends, Query, Request
from pydantic import AfterValidator, BaseModel, Field, StringConstraints, model_validator

from app.modules.catalog.application import CatalogService
from app.modules.catalog.domain import MAX_LEAD_MINUTES, CalendarColor
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import Permission
from app.modules.settings.api import valid_timezone

router = APIRouter(tags=["catalog"], dependencies=[Depends(require(Permission.CATALOG_READ))])
MANAGE = [Depends(require(Permission.CATALOG_MANAGE)), Depends(require_csrf)]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Duration = Annotated[int, Field(ge=5, le=480, multiple_of=5)]
Buffer = Annotated[int, Field(ge=0, le=240, multiple_of=5)]
MaxBlocks = Annotated[int, Field(ge=1, le=12)]
LeadMinutes = Annotated[int, Field(ge=0, le=MAX_LEAD_MINUTES)]
AdvanceDays = Annotated[int, Field(ge=1, le=730)]
Timezone = Annotated[str, AfterValidator(valid_timezone)]


class CalendarCreateIn(StrictModel):
    name: Name
    description: Description | None = None
    color: CalendarColor
    block_minutes: Duration
    slot_step_minutes: Duration | None = Field(
        default=None, description="Si se omite, es igual a `block_minutes`"
    )
    buffer_minutes: Buffer = 0
    max_blocks: MaxBlocks = 1
    change_window_minutes: LeadMinutes = 1440
    min_notice_minutes: LeadMinutes = 0
    max_advance_days: AdvanceDays = 90
    allow_no_show: bool = True
    day_flow_enabled: bool = True
    show_subject_on_display: bool = False

    @model_validator(mode="after")
    def default_step(self) -> Self:
        if self.slot_step_minutes is None:
            self.slot_step_minutes = self.block_minutes
        return self


class CalendarUpdateIn(StrictModel):
    """Solo cambia lo enviado. Los valores por defecto no se aplican."""

    name: Name = ""
    description: Description | None = None
    color: CalendarColor = CalendarColor.BLUE
    block_minutes: Duration = 5
    slot_step_minutes: Duration = 5
    buffer_minutes: Buffer = 0
    max_blocks: MaxBlocks = 1
    change_window_minutes: LeadMinutes = 0
    min_notice_minutes: LeadMinutes = 0
    max_advance_days: AdvanceDays = 1
    allow_no_show: bool = True
    day_flow_enabled: bool = True
    show_subject_on_display: bool = False
    is_active: bool = True


class CalendarOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    color: CalendarColor
    block_minutes: int
    slot_step_minutes: int
    buffer_minutes: int
    max_blocks: int
    change_window_minutes: int
    min_notice_minutes: int
    max_advance_days: int
    allow_no_show: bool
    day_flow_enabled: bool
    show_subject_on_display: bool
    is_active: bool
    resource_ids: list[uuid.UUID]


class CalendarListOut(BaseModel):
    items: list[CalendarOut]
    total: int


class CalendarResourcesIn(StrictModel):
    resource_ids: Annotated[set[uuid.UUID], Field(max_length=500)]


class ResourceCreateIn(StrictModel):
    name: Name
    timezone: Timezone | None = Field(default=None, description="Nulo: la de la empresa")


class ResourceUpdateIn(StrictModel):
    """Solo cambia lo enviado. Los valores por defecto no se aplican."""

    name: Name = ""
    timezone: Timezone | None = None
    is_active: bool = True


class ResourceOut(BaseModel):
    id: uuid.UUID
    name: str
    timezone: str | None
    is_active: bool
    has_schedule: bool


class ResourceListOut(BaseModel):
    items: list[ResourceOut]
    total: int


def get_catalog(request: Request) -> CatalogService:
    service: CatalogService = request.app.state.catalog
    return service


CatalogDep = Annotated[CatalogService, Depends(get_catalog)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/calendars")
def list_calendars(catalog: CatalogDep, limit: Limit = 50, offset: Offset = 0) -> CalendarListOut:
    items, total = catalog.list_calendars(limit, offset)
    return CalendarListOut(
        items=[CalendarOut.model_validate(item, from_attributes=True) for item in items],
        total=total,
    )


@router.post("/calendars", status_code=201, dependencies=MANAGE)
def create_calendar(data: CalendarCreateIn, catalog: CatalogDep) -> CalendarOut:
    calendar = catalog.create_calendar(data.model_dump())
    return CalendarOut.model_validate(calendar, from_attributes=True)


@router.patch("/calendars/{calendar_id}", dependencies=MANAGE)
def update_calendar(
    calendar_id: uuid.UUID, data: CalendarUpdateIn, catalog: CatalogDep
) -> CalendarOut:
    calendar = catalog.update_calendar(calendar_id, data.model_dump(exclude_unset=True))
    return CalendarOut.model_validate(calendar, from_attributes=True)


@router.put("/calendars/{calendar_id}/resources", dependencies=MANAGE)
def set_calendar_resources(
    calendar_id: uuid.UUID, data: CalendarResourcesIn, catalog: CatalogDep
) -> CalendarOut:
    calendar = catalog.set_resources(calendar_id, data.resource_ids)
    return CalendarOut.model_validate(calendar, from_attributes=True)


@router.get("/resources")
def list_resources(catalog: CatalogDep, limit: Limit = 50, offset: Offset = 0) -> ResourceListOut:
    items, total = catalog.list_resources(limit, offset)
    return ResourceListOut(
        items=[ResourceOut.model_validate(item, from_attributes=True) for item in items],
        total=total,
    )


@router.post("/resources", status_code=201, dependencies=MANAGE)
def create_resource(data: ResourceCreateIn, catalog: CatalogDep) -> ResourceOut:
    resource = catalog.create_resource(data.model_dump())
    return ResourceOut.model_validate(resource, from_attributes=True)


@router.patch("/resources/{resource_id}", dependencies=MANAGE)
def update_resource(
    resource_id: uuid.UUID, data: ResourceUpdateIn, catalog: CatalogDep
) -> ResourceOut:
    resource = catalog.update_resource(resource_id, data.model_dump(exclude_unset=True))
    return ResourceOut.model_validate(resource, from_attributes=True)
