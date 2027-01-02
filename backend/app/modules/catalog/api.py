import uuid
from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.modules.availability.domain import WeeklyWindow
from app.modules.catalog.application import CatalogService, FieldValues
from app.modules.catalog.infrastructure import CalendarField
from app.modules.catalog.schemas import (
    CalendarCreateIn,
    CalendarListOut,
    CalendarOut,
    CalendarResourcesIn,
    CalendarUpdateIn,
    FieldIn,
    FieldListOut,
    FieldOut,
    FieldsIn,
    FromTemplateIn,
    ResourceCreateIn,
    ResourceListOut,
    ResourceOut,
    ResourceSavedOut,
    ResourceUpdateIn,
)
from app.modules.catalog.templates import Template, TemplateListOut, get_template, load_templates
from app.modules.identity.api import require, require_csrf
from app.modules.identity.domain import Permission

router = APIRouter(tags=["catalog"], dependencies=[Depends(require(Permission.CATALOG_READ))])
CAN_MANAGE = Depends(require(Permission.CATALOG_MANAGE))
MANAGE = [CAN_MANAGE, Depends(require_csrf)]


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
) -> ResourceSavedOut:
    changes = data.model_dump(exclude_unset=True)
    resource, affected = catalog.update_resource(resource_id, changes)
    saved = ResourceOut.model_validate(resource, from_attributes=True)
    return ResourceSavedOut(**saved.model_dump(), affected=affected)


def _values(fields: Sequence[FieldIn]) -> list[FieldValues]:
    return [FieldValues(**field.model_dump()) for field in fields]


def _fields(fields: Sequence[CalendarField]) -> FieldListOut:
    return FieldListOut(
        fields=[FieldOut.model_validate(field, from_attributes=True) for field in fields]
    )


@router.get("/calendars/{calendar_id}/fields")
def read_fields(calendar_id: uuid.UUID, catalog: CatalogDep) -> FieldListOut:
    return _fields(catalog.get_fields(calendar_id))


@router.put("/calendars/{calendar_id}/fields", dependencies=MANAGE)
def replace_fields(calendar_id: uuid.UUID, data: FieldsIn, catalog: CatalogDep) -> FieldListOut:
    return _fields(catalog.replace_fields(calendar_id, _values(data.fields)))


@router.get("/calendar-templates", dependencies=[CAN_MANAGE])
def list_templates() -> TemplateListOut:
    return TemplateListOut(items=list(load_templates()))


@router.post("/calendars/from-template", status_code=201, dependencies=MANAGE)
def create_from_template(data: FromTemplateIn, catalog: CatalogDep) -> CalendarOut:
    template: Template = get_template(data.template)
    calendar = catalog.create_configured(
        calendar={**template.calendar.model_dump(), "name": data.name},
        fields=_values(template.fields),
        resource_ids=data.resource_ids,
        new_resources=[{"name": name, "location": data.location} for name in data.new_resources],
        windows=[
            WeeklyWindow(weekday, hours.start_minute, hours.end_minute)
            for hours in template.schedule
            for weekday in hours.weekdays
        ],
    )
    return CalendarOut.model_validate(calendar, from_attributes=True)
