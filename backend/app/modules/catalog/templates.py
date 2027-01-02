"""Plantillas de rubro (RF-25, DR-46): archivos JSON en `templates/`.

Agregar un rubro es agregar un archivo; no requiere programar.
"""

from functools import cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.core.errors import AppError
from app.modules.availability.api import WindowIn
from app.modules.catalog.schemas import CalendarCreateIn, FieldIn, Name
from app.modules.identity.api import StrictModel


class TemplateHours(StrictModel):
    weekdays: Annotated[list[int], Field(min_length=1)]
    start_minute: int
    end_minute: int

    def model_post_init(self, _: object) -> None:
        for weekday in self.weekdays:
            WindowIn(weekday=weekday, start_minute=self.start_minute, end_minute=self.end_minute)


class Template(StrictModel):
    key: str
    category: Literal["logistics", "health", "services", "spaces", "office"]
    title: str
    summary: str
    calendar: CalendarCreateIn
    fields: list[FieldIn]
    resources: list[Name]
    schedule: list[TemplateHours]


class TemplateListOut(BaseModel):
    items: list[Template]


@cache
def load_templates() -> tuple[Template, ...]:
    files = sorted(Path(__file__).with_name("templates").glob("*.json"))
    return tuple(Template.model_validate_json(file.read_bytes()) for file in files)


def get_template(key: str) -> Template:
    for template in load_templates():
        if template.key == key:
            return template
    raise AppError(404, "NOT_FOUND", "No encontrado")
