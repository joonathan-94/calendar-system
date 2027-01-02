"""Archivos de un reporte: Excel para las personas, CSV para otros sistemas (RF-30)."""

import csv
import io
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any
from zoneinfo import ZoneInfo

import xlsxwriter  # type: ignore[import-untyped]

from app.modules.bookings.domain import BookingStatus, FieldValue
from app.modules.catalog.domain import FieldType
from app.modules.reports.application import Details, Period, Report
from app.modules.reports.domain import Tally

Cell = str | int | float | date | time | None
Table = tuple[Sequence[str], Iterator[Sequence[Cell]]]

STATUSES = {
    BookingStatus.CONFIRMED: "Confirmada",
    BookingStatus.COMPLETED: "Completada",
    BookingStatus.NO_SHOW: "Inasistencia",
    BookingStatus.CANCELLED: "Cancelada",
}
BOOKING_COLUMNS = (
    "Fecha",
    "Inicio",
    "Término",
    "Zona horaria",
    "Estado",
    "Cliente o asunto",
    "Calendario",
    "Recurso",
    "Ubicación",
    "Llegada",
    "Inicio de atención",
    "Reservada por",
)
COUNT_COLUMNS = ("Reservas", "Confirmadas", "Completadas", "Inasistencias", "Canceladas")
# Una planilla ejecuta como fórmula lo que comienza así.
FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def booking_table(details: Details) -> Table:
    """Una fila por reserva, en la hora local del recurso, y una columna por dato de formulario.

    Los campos con el mismo nombre en varios calendarios comparten su columna.
    """
    labels = list(dict.fromkeys(field.label for field in details.fields))
    fields = {(item.calendar_id, item.label): item for item in details.fields}

    def answer(row: Any, label: str) -> Cell:
        field = fields.get((row.calendar_id, label))
        if field is None or field.key not in row.extra_data:
            return None
        return _readable(FieldType(field.type), field.options or [], row.extra_data[field.key])

    def rows() -> Iterator[Sequence[Cell]]:
        for row in details.bookings:
            zone = ZoneInfo(row.timezone)
            start, end = row.start_at.astimezone(zone), row.end_at.astimezone(zone)
            yield (
                start.date(),
                _clock(start),
                _clock(end),
                row.timezone,
                STATUSES[BookingStatus(row.status)],
                row.subject,
                row.calendar,
                row.resource,
                row.location,
                _clock(row.arrived_at, zone),
                _clock(row.service_started_at, zone),
                row.requested_by,
                *(answer(row, label) for label in labels),
            )

    return (*BOOKING_COLUMNS, *labels), rows()


def _clock(instant: datetime | None, zone: ZoneInfo | None = None) -> time | None:
    if instant is None:
        return None
    return instant.astimezone(zone or instant.tzinfo).time().replace(microsecond=0)


def _readable(type_: FieldType, options: Sequence[dict[str, Any]], value: FieldValue) -> Cell:
    match type_:
        case FieldType.BOOLEAN:
            return "Sí" if value else "No"
        case FieldType.DATE:
            return date.fromisoformat(str(value))
        case FieldType.SELECT:
            return next((str(x["label"]) for x in options if x["value"] == value), str(value))
        case _:
            return value


def build_csv(details: Details) -> bytes:
    """Separado por comas y con fechas ISO. El BOM permite reconocer las tildes."""
    header, rows = booking_table(details)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([_plain(item) for item in header])
    writer.writerows([_plain(item) for item in row] for row in rows)
    return buffer.getvalue().encode("utf-8-sig")


def _plain(value: Cell) -> Cell:
    if isinstance(value, time):
        return value.isoformat("minutes")
    return f"'{value}" if isinstance(value, str) and value.startswith(FORMULA_STARTS) else value


@dataclass(frozen=True)
class Heading:
    company: str
    scope: Sequence[tuple[str, str]]
    """Con qué se filtró, para que el archivo se entienda solo."""
    created_at: datetime


class _Book:
    """Escribe tablas con formato. Los textos nunca se interpretan como fórmulas."""

    def __init__(self, buffer: io.BytesIO) -> None:
        # `constant_memory` guarda cada hoja en un temporal, que se borra al cerrar.
        self.file = xlsxwriter.Workbook(buffer, {"constant_memory": True})
        add = self.file.add_format
        self.title = add({"bold": True, "font_size": 16})
        self.header = add({"bold": True, "bg_color": "#E8ECF4", "bottom": 1, "text_wrap": True})
        self.label = add({"font_color": "#566072"})
        self.percent = add({"num_format": "0.0%"})
        self.decimal = add({"num_format": "#,##0.0"})
        self.date = add({"num_format": "dd-mm-yyyy", "align": "left"})
        self.time = add({"num_format": "hh:mm", "align": "left"})

    def write(self, sheet: Any, row: int, column: int, value: Cell, percent: bool = False) -> None:
        match value:
            case None:
                return
            case str():
                sheet.write_string(row, column, value)
            case date():
                sheet.write_datetime(row, column, value, self.date)
            case time():
                sheet.write_datetime(row, column, value, self.time)
            case float():
                sheet.write_number(row, column, value, self.percent if percent else self.decimal)
            case _:
                sheet.write_number(row, column, value)

    def table(self, name: str, table: Table, widths: Sequence[int], percents: str = "") -> int:
        """Agrega una hoja con encabezado fijo y filtros. Devuelve cuántas filas escribió."""
        header, rows = table
        sheet = self.file.add_worksheet(name)
        sheet.freeze_panes(1, 0)
        for column, title in enumerate(header):
            sheet.set_column(column, column, widths[min(column, len(widths) - 1)])
            sheet.write_string(0, column, title, self.header)
        count = 0
        for count, values in enumerate(rows, start=1):
            for column, value in enumerate(values):
                self.write(sheet, count, column, value, header[column] in percents)
        sheet.autofilter(0, 0, count, len(header) - 1)
        return count


def build_xlsx(report: Report, details: Details, heading: Heading) -> bytes:
    buffer = io.BytesIO()
    book = _Book(buffer)
    summary = book.file.add_worksheet("Resumen")
    _write_summary(book, summary, report, heading)
    days = book.table("Por día", _day_table(report), [14, 12])
    percents = "Ocupación Tasa de inasistencia"
    book.table("Por calendario", _calendar_table(report.current), [34, 13], percents)
    book.table("Por recurso", _resource_table(report.current), [26, 26, 13], percents)
    book.table("Reservas", booking_table(details), [12, 9, 9, 19, 13, 34, 26, 22, 22, 10, 12, 24])
    if days:
        summary.insert_chart("E3", _day_chart(book.file, days))
    book.file.close()
    return buffer.getvalue()


def _write_summary(book: _Book, sheet: Any, report: Report, heading: Heading) -> None:
    current, previous = report.current, report.previous
    sheet.set_column(0, 0, 34)
    sheet.set_column(1, 2, 18)
    sheet.hide_gridlines(2)
    sheet.write_string(0, 0, heading.company, book.title)
    facts = [
        ("Período", f"{current.first:%d-%m-%Y} a {current.last:%d-%m-%Y}"),
        *heading.scope,
        ("Generado", f"{heading.created_at:%d-%m-%Y %H:%M}"),
    ]
    row = 2
    for label, text in facts:
        sheet.write_string(row, 0, label, book.label)
        sheet.write_string(row, 1, text)
        row += 1
    row += 1
    for column, title in enumerate(("Indicador", "Período", "Período anterior")):
        sheet.write_string(row, column, title, book.header)
    now, before = current.totals, previous.totals
    figures: list[tuple[str, Cell, Cell, bool]] = [
        ("Reservas", now.total, before.total, False),
        ("Completadas", now.completed, before.completed, False),
        ("Inasistencias", now.no_show, before.no_show, False),
        ("Canceladas", now.cancelled, before.cancelled, False),
        ("Sin cerrar", now.unclosed, before.unclosed, False),
        ("Tasa de inasistencia", now.no_show_rate, before.no_show_rate, True),
        ("Tasa de cancelación", now.cancel_rate, before.cancel_rate, True),
        ("Ocupación", current.occupancy, previous.occupancy, True),
        ("Espera promedio (minutos)", now.average_wait, before.average_wait, False),
    ]
    for label, value, old, percent in figures:
        row += 1
        sheet.write_string(row, 0, label)
        book.write(sheet, row, 1, value, percent)
        book.write(sheet, row, 2, old, percent)


def _counts(tally: Tally) -> tuple[int, ...]:
    return (tally.total, tally.confirmed, tally.completed, tally.no_show, tally.cancelled)


def _day_table(report: Report) -> Table:
    return ("Fecha", *COUNT_COLUMNS), ((day, *_counts(x)) for day, x in report.days.items())


def _calendar_table(period: Period) -> Table:
    rows: Iterator[Sequence[Cell]] = (
        (use.calendar.name, *_counts(use.tally), use.tally.no_show_rate) for use in period.calendars
    )
    return ("Calendario", *COUNT_COLUMNS, "Tasa de inasistencia"), rows


def _resource_table(period: Period) -> Table:
    header = ("Recurso", "Ubicación", *COUNT_COLUMNS, "Horas reservadas", "Ocupación")
    rows: Iterator[Sequence[Cell]] = (
        (
            use.resource.name,
            use.resource.location,
            *_counts(use.tally),
            use.tally.booked_minutes / 60,
            use.occupancy,
        )
        for use in period.resources
    )
    return header, rows


def _day_chart(file: Any, days: int) -> Any:
    chart = file.add_chart({"type": "column", "subtype": "stacked"})
    colors = {2: "#2563EB", 3: "#15803D", 4: "#B45309", 5: "#4B5563"}
    for column, color in colors.items():
        chart.add_series(
            {
                "name": ["Por día", 0, column],
                "categories": ["Por día", 1, 0, days, 0],
                "values": ["Por día", 1, column, days, column],
                "fill": {"color": color},
                "gap": 60,
            }
        )
    chart.set_title({"name": "Reservas por día", "name_font": {"size": 12}})
    chart.set_legend({"position": "bottom"})
    chart.set_y_axis({"major_gridlines": {"visible": True, "line": {"color": "#E3E7EE"}}})
    chart.set_size({"width": 760, "height": 360})
    return chart


def file_name(first: date, last: date, extension: str) -> str:
    return f"reporte-{first}-a-{last}.{extension}"
