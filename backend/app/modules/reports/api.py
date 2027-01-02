import uuid
from datetime import date
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, Field

from app.modules.availability.slots_api import Day
from app.modules.bookings.api import ActorDep, BookingOut, BookingsDep, booking_output
from app.modules.identity.api import SessionDep, require
from app.modules.identity.domain import Permission
from app.modules.reports.application import (
    DashboardService,
    Period,
    ReportFilter,
    ReportService,
    ResourceUse,
)
from app.modules.reports.domain import Tally
from app.modules.reports.export import Heading, build_csv, build_xlsx, file_name

router = APIRouter(
    prefix="/reports", tags=["reports"], dependencies=[Depends(require(Permission.REPORTS_READ))]
)
dashboard_router = APIRouter(
    prefix="/dashboard",
    tags=["reports"],
    dependencies=[Depends(require(Permission.BOOKINGS_READ_ALL))],
)
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

Rate = Annotated[float | None, Field(description="De 0 a 1; nulo si no hay con qué calcularla")]


class CountsOut(BaseModel):
    total: int
    confirmed: int
    completed: int
    no_show: int
    cancelled: int


class TotalsOut(CountsOut):
    unclosed: int = Field(description="Confirmadas cuya hora ya pasó")
    no_show_rate: Rate = Field(description="Inasistencias sobre las cerradas")
    cancel_rate: Rate = Field(description="Canceladas sobre el total")
    average_wait: float | None = Field(description="Minutos entre la llegada y la atención")


class PeriodOut(BaseModel):
    first: date
    last: date
    totals: TotalsOut
    occupancy: Rate = Field(description="Tiempo reservado sobre tiempo de atención (DR-50)")


class DayOut(CountsOut):
    day: date


class CalendarUseOut(TotalsOut):
    id: uuid.UUID
    name: str
    color: str


class ResourceUseOut(CountsOut):
    id: uuid.UUID
    name: str
    location: str | None
    booked_minutes: int
    available_minutes: int | None = Field(description="Nulo si el recurso está inactivo")
    occupancy: Rate


class HourOut(BaseModel):
    weekday: int = Field(description="1 es lunes")
    hour: int = Field(description="Hora local del recurso")
    total: int


class ReportOut(BaseModel):
    """`days` y `hours` traen solo los que tienen reservas."""

    current: PeriodOut
    previous: PeriodOut
    days: list[DayOut]
    calendars: list[CalendarUseOut]
    resources: list[ResourceUseOut]
    hours: list[HourOut]


class DayTotalOut(BaseModel):
    day: date
    total: int


class DashboardOut(BaseModel):
    today: date
    totals: CountsOut
    waiting: int = Field(description="Llegaron y aún no comienza su atención")
    in_service: int
    occupancy: Rate
    resources: list[ResourceUseOut] = Field(description="Los que atienden hoy")
    upcoming: list[BookingOut] = Field(description="Confirmadas que no han terminado")
    days: list[DayTotalOut] = Field(description="Hoy y los seis días siguientes, sin canceladas")
    unclosed: int = Field(description="Confirmadas de días anteriores, desde `unclosed_since`")
    unclosed_since: date


def get_reports(request: Request) -> ReportService:
    service: ReportService = request.app.state.reports
    return service


def get_dashboard(request: Request) -> DashboardService:
    service: DashboardService = request.app.state.dashboard
    return service


def report_filter(
    first: Annotated[Day, Query(alias="from", description="Fecha en la zona de la empresa")],
    last: Annotated[Day, Query(alias="to", description="Inclusive; hasta 366 días")],
    calendar_id: uuid.UUID | None = None,
    resource_id: uuid.UUID | None = None,
) -> ReportFilter:
    return ReportFilter(first, last, calendar_id, resource_id)


ReportsDep = Annotated[ReportService, Depends(get_reports)]
FilterDep = Annotated[ReportFilter, Depends(report_filter)]


def _counts(tally: Tally) -> dict[str, int]:
    return {name: getattr(tally, name) for name in CountsOut.model_fields}


def _totals(tally: Tally) -> dict[str, float | None]:
    return {name: getattr(tally, name) for name in TotalsOut.model_fields}


def _period(period: Period) -> PeriodOut:
    return PeriodOut(
        first=period.first,
        last=period.last,
        totals=TotalsOut.model_validate(_totals(period.totals)),
        occupancy=period.occupancy,
    )


def _resource(use: ResourceUse) -> ResourceUseOut:
    return ResourceUseOut(
        id=use.resource.id,
        name=use.resource.name,
        location=use.resource.location,
        booked_minutes=use.tally.booked_minutes,
        available_minutes=use.available_minutes,
        occupancy=use.occupancy,
        **_counts(use.tally),
    )


@router.get("/summary")
def read_report(service: ReportsDep, search: FilterDep) -> ReportOut:
    """Totales del período y del anterior de igual largo, con su detalle por día y por uso."""
    report = service.report(search)
    return ReportOut(
        current=_period(report.current),
        previous=_period(report.previous),
        days=[DayOut(day=day, **_counts(tally)) for day, tally in report.days.items()],
        calendars=[
            CalendarUseOut.model_validate(
                {
                    "id": use.calendar.id,
                    "name": use.calendar.name,
                    "color": use.calendar.color,
                    **_totals(use.tally),
                }
            )
            for use in report.current.calendars
        ],
        resources=[_resource(use) for use in report.current.resources],
        hours=[
            HourOut(weekday=weekday, hour=hour, total=total)
            for weekday, hour, total in report.hours
        ],
    )


def _attachment(content: bytes, media_type: str, search: ReportFilter, extension: str) -> Response:
    name = file_name(search.first, search.last, extension)
    return Response(
        content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get(
    "/bookings.csv",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}}},
)
def export_csv(service: ReportsDep, search: FilterDep, actor: ActorDep) -> Response:
    """El detalle de las reservas, para otros sistemas."""
    content = build_csv(service.details(actor, search))
    return _attachment(content, "text/csv; charset=utf-8", search, "csv")


@router.get(
    "/report.xlsx",
    response_class=Response,
    responses={200: {"content": {XLSX: {}}}},
)
def export_xlsx(
    service: ReportsDep, search: FilterDep, actor: ActorDep, session: SessionDep
) -> Response:
    """El resumen y el detalle en un libro de Excel."""
    report, details = service.report(search), service.details(actor, search)
    heading = Heading(
        company=session.company.name,
        scope=service.scope(search),
        created_at=service.clock().astimezone(ZoneInfo(session.company.timezone)),
    )
    return _attachment(build_xlsx(report, details, heading), XLSX, search, "xlsx")


@dashboard_router.get("")
def read_dashboard(
    service: Annotated[DashboardService, Depends(get_dashboard)],
    bookings: BookingsDep,
    actor: ActorDep,
    session: SessionDep,
) -> DashboardOut:
    """El estado del día para comenzar a trabajar."""
    found = service.today(actor)
    return DashboardOut(
        today=found.today,
        totals=CountsOut(**_counts(found.totals)),
        waiting=found.waiting,
        in_service=found.in_service,
        occupancy=found.occupancy,
        resources=[_resource(use) for use in found.resources],
        upcoming=[booking_output(item, session, bookings) for item in found.upcoming],
        days=[DayTotalOut(day=day, total=total) for day, total in found.days],
        unclosed=found.unclosed,
        unclosed_since=found.unclosed_since,
    )
