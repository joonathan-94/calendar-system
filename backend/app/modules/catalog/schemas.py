"""Contratos de la API del catálogo. Las plantillas de rubro se validan con los mismos."""

import uuid
from typing import Annotated, Self

from pydantic import AfterValidator, BaseModel, Field, StringConstraints, model_validator

from app.modules.catalog.domain import MAX_LEAD_MINUTES, CalendarColor, FieldType, has_repeated
from app.modules.identity.api import AffectedOut, StrictModel
from app.modules.settings.api import valid_timezone

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Location = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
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
    subject_label: Label | None = Field(
        default=None, description="Cómo se pide el cliente o asunto; nulo: texto general"
    )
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
    subject_label: Label | None = None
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
    subject_label: str | None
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
    location: Location | None = Field(default=None, description="Bodega, sede o dirección")
    timezone: Timezone | None = Field(default=None, description="Nulo: la de la empresa")


class ResourceUpdateIn(StrictModel):
    """Solo cambia lo enviado. Los valores por defecto no se aplican."""

    name: Name = ""
    location: Location | None = None
    timezone: Timezone | None = None
    is_active: bool = True


class ResourceOut(BaseModel):
    id: uuid.UUID
    name: str
    location: str | None
    timezone: str | None
    is_active: bool
    has_schedule: bool


class ResourceSavedOut(ResourceOut, AffectedOut):
    pass


class ResourceListOut(BaseModel):
    items: list[ResourceOut]
    total: int


class FieldIn(StrictModel):
    """Con `id` se edita un campo existente; sin él se crea."""

    id: uuid.UUID | None = None
    label: Label
    type: FieldType = Field(description="No se puede cambiar después")
    required: bool = False
    options: Annotated[list[Label], Field(max_length=50, description="Solo para `select`")] = []
    show_in_summary: bool = False
    visible_on_display: bool = False
    is_active: bool = True

    @model_validator(mode="after")
    def options_match_type(self) -> Self:
        if (self.type is FieldType.SELECT) != bool(self.options):
            raise ValueError("Solo los campos de lista llevan opciones, y necesitan al menos una")
        if has_repeated(self.options):
            raise ValueError("Hay opciones repetidas")
        return self


class FieldsIn(StrictModel):
    """Formulario completo, en orden. Los campos que no se envían se desactivan."""

    fields: Annotated[list[FieldIn], Field(max_length=100)]

    @model_validator(mode="after")
    def unique_ids(self) -> Self:
        ids = [field.id for field in self.fields if field.id]
        if len(ids) != len(set(ids)):
            raise ValueError("Hay campos repetidos")
        return self


class FieldOptionOut(BaseModel):
    value: str
    label: str
    is_active: bool


class FieldOut(BaseModel):
    id: uuid.UUID
    key: str
    label: str
    type: FieldType
    required: bool
    options: list[FieldOptionOut] | None
    show_in_summary: bool
    visible_on_display: bool
    is_active: bool


class FieldListOut(BaseModel):
    fields: list[FieldOut]


class FromTemplateIn(StrictModel):
    template: str
    name: Name
    resource_ids: Annotated[
        set[uuid.UUID], Field(max_length=500, description="Recursos existentes; no se modifican")
    ] = set()
    new_resources: Annotated[
        list[Name], Field(max_length=50, description="Se crean con el horario de la plantilla")
    ] = []
    location: Location | None = Field(default=None, description="De los recursos nuevos")

    @model_validator(mode="after")
    def some_resource(self) -> Self:
        if not self.resource_ids and not self.new_resources:
            raise ValueError("Se necesita al menos un recurso")
        if has_repeated(self.new_resources):
            raise ValueError("Hay recursos repetidos")
        return self
