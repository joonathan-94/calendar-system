import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field

from app import __version__
from app.modules.bookings.agenda_api import SummaryOut
from app.modules.bookings.display import DisplayProgress, DisplayService
from app.modules.identity.api import require
from app.modules.identity.domain import Permission

router = APIRouter(
    prefix="/display",
    tags=["bookings"],
    dependencies=[Depends(require(Permission.DISPLAY_READ))],
)


class _Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class DisplayCalendarOut(_Out):
    id: uuid.UUID
    name: str


class DisplayResourceOut(DisplayCalendarOut):
    location: str | None


class DisplayEntryOut(_Out):
    """Sin calendario, versión ni quién la pidió: la pantalla la ve cualquiera (DR-40)."""

    id: uuid.UUID
    resource_name: str
    resource_location: str | None
    timezone: str
    start_at: datetime
    end_at: datetime
    progress: DisplayProgress | None
    subject: str | None = Field(description="Nulo si el calendario no permite mostrarlo")
    details: list[SummaryOut] = Field(description="Solo los campos marcados para la pantalla")


class DisplayOut(_Out):
    now: datetime = Field(description="Hora del servidor: el reloj de un televisor puede fallar")
    version: str = Field(description="Si cambia, la pantalla se vuelve a cargar")
    show_logo: bool
    calendars: list[DisplayCalendarOut]
    resources: list[DisplayResourceOut]
    entries: list[DisplayEntryOut]


def get_display(request: Request) -> DisplayService:
    service: DisplayService = request.app.state.display
    return service


@router.get("")
def read_display(
    service: Annotated[DisplayService, Depends(get_display)],
    calendar_id: uuid.UUID | None = None,
    resource_id: uuid.UUID | None = None,
) -> DisplayOut:
    """Las reservas confirmadas de hoy que siguen pendientes o en atención, por hora."""
    display = service.get(calendar_id, resource_id)
    return DisplayOut(
        now=display.now,
        version=__version__,
        show_logo=display.show_logo,
        calendars=[DisplayCalendarOut.model_validate(item) for item in display.calendars],
        resources=[DisplayResourceOut.model_validate(item) for item in display.resources],
        entries=[
            DisplayEntryOut.model_validate(item, from_attributes=True) for item in display.entries
        ],
    )
