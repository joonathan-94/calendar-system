"""Cupos de un calendario: consulta y validación con las mismas reglas (RF-10, RF-26)."""

import uuid
from collections.abc import Collection, Iterator, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from heapq import merge
from itertools import islice
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.infrastructure import AvailabilityBlock
from app.modules.availability.slots import (
    BlockedDays,
    Interval,
    SlotProblem,
    SlotRules,
    find_slots,
    slot_problem,
)
from app.modules.bookings.infrastructure import Booking, require_visible
from app.modules.catalog.infrastructure import Calendar, Resource
from app.modules.identity.domain import Actor, Permission
from app.modules.settings.infrastructure import CompanySettings

MAX_RANGE_DAYS = 31
NEXT_SLOTS = 5
ONE_DAY = timedelta(days=1)
PROBLEMS = {
    SlotProblem.UNAVAILABLE: (422, "BOOKING_SLOT_UNAVAILABLE", "Ese horario no se ofrece"),
    SlotProblem.OUT_OF_RANGE: (422, "BOOKING_OUT_OF_RANGE", "Fuera del plazo para reservar"),
    SlotProblem.TAKEN: (409, "BOOKING_TIME_CONFLICT", "El horario ya está ocupado"),
}


@dataclass(frozen=True)
class Slot:
    """Los instantes llevan el offset de la zona del recurso."""

    resource_id: uuid.UUID
    timezone: str
    start_at: datetime
    end_at: datetime


@dataclass(frozen=True)
class SlotRequest:
    calendar_id: uuid.UUID
    blocks: int
    resource_id: uuid.UUID | None
    actor: Actor
    booking_id: uuid.UUID | None = None


@dataclass(frozen=True)
class Agenda:
    """Lo que ocupa o cierra cada recurso en el rango consultado."""

    company_timezone: str
    blocks: Sequence[AvailabilityBlock]
    busy: Mapping[uuid.UUID, Sequence[Interval]]

    def timezone(self, resource: Resource) -> str:
        return resource.timezone or self.company_timezone

    def blocked(self, resource: Resource) -> list[BlockedDays]:
        return [
            BlockedDays(item.starts_on, item.ends_on, item.start_minute, item.end_minute)
            for item in self.blocks
            if item.resource_id in (None, resource.id)
        ]


def load_blocks(
    db: Session, resource_ids: Collection[uuid.UUID], first: date, last: date
) -> Sequence[AvailabilityBlock]:
    """Los de estos recursos y los de toda la empresa que tocan el rango."""
    return db.scalars(
        select(AvailabilityBlock).where(
            AvailabilityBlock.ends_on >= first,
            AvailabilityBlock.starts_on <= last,
            or_(
                AvailabilityBlock.resource_id.is_(None),
                AvailabilityBlock.resource_id.in_(resource_ids),
            ),
        )
    ).all()


def _load_agenda(
    db: Session,
    resource_ids: Collection[uuid.UUID],
    first: date,
    last: date,
    ignored: uuid.UUID | None,
) -> Agenda:
    # Un día extra por lado: la fecha local del recurso puede diferir de la fecha UTC.
    first, last = first - ONE_DAY, last + ONE_DAY
    blocks = load_blocks(db, resource_ids, first, last)
    taken = select(Booking.resource_id, Booking.start_at, Booking.occupied_until).where(
        Booking.resource_id.in_(resource_ids),
        Booking.status != "cancelled",
        Booking.occupied_until > first,
        Booking.start_at < last + ONE_DAY,
    )
    if ignored is not None:
        taken = taken.where(Booking.id != ignored)
    busy: dict[uuid.UUID, list[Interval]] = {}
    for resource_id, start, end in db.execute(taken.order_by(Booking.start_at)):
        busy.setdefault(resource_id, []).append(Interval(start, end))
    return Agenda(db.get_one(CompanySettings, 1).timezone, blocks, busy)


def weekly_windows(resource: Resource) -> list[WeeklyWindow]:
    return [
        WeeklyWindow(rule.weekday, rule.start_minute, rule.end_minute) for rule in resource.rules
    ]


def _rules(
    calendar: Calendar, blocks: int, now: datetime, actor: Actor, *, bounded: bool = False
) -> SlotRules:
    # DR-38: la anticipación y el plazo no rigen para quien resuelve excepciones.
    exempt = actor.can(Permission.BOOKINGS_OVERRIDE_WINDOW)
    return SlotRules(
        block=timedelta(minutes=calendar.block_minutes),
        blocks=blocks,
        step_minutes=calendar.slot_step_minutes,
        buffer=timedelta(minutes=calendar.buffer_minutes),
        now=now,
        min_notice=timedelta(minutes=0 if exempt else calendar.min_notice_minutes),
        max_advance_days=None if exempt and not bounded else calendar.max_advance_days,
        allow_ongoing=actor.can(Permission.BOOKINGS_CLOSE),
    )


def _require_bookable(calendar: Calendar | None, blocks: int) -> Calendar:
    if calendar is None or not calendar.is_active:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    if blocks > calendar.max_blocks:
        raise AppError(422, "VALIDATION_ERROR", "Supera el máximo de bloques")
    return calendar


def require_slot(
    db: Session,
    calendar: Calendar,
    resource: Resource,
    start: datetime,
    blocks: int,
    now: datetime,
    actor: Actor,
    ignored: uuid.UUID | None = None,
) -> None:
    """Rechaza un inicio que la consulta de cupos no ofrecería (docs/07 §2)."""
    _require_bookable(calendar, blocks)
    if not resource.is_active or resource.id not in calendar.resource_ids:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    agenda = _load_agenda(db, [resource.id], start.date(), start.date(), ignored)
    problem = slot_problem(
        start,
        weekly_windows(resource),
        ZoneInfo(agenda.timezone(resource)),
        _rules(calendar, blocks, now, actor),
        agenda.blocked(resource),
        agenda.busy.get(resource.id, ()),
    )
    if problem is not None:
        raise AppError(*PROBLEMS[problem])


@dataclass(frozen=True)
class SlotService:
    sessions: SessionFactory
    clock: Clock

    def between(self, request: SlotRequest, first: date, last: date) -> Sequence[Slot]:
        if not 0 <= (last - first).days < MAX_RANGE_DAYS:
            raise AppError(422, "VALIDATION_ERROR", f"Pida de 1 a {MAX_RANGE_DAYS} días")
        return list(self._search(request, first, last))

    def upcoming(self, request: SlotRequest, first: date | None) -> Sequence[Slot]:
        """Los primeros cupos dentro del plazo del calendario, también para quien no lo tiene."""
        return list(islice(self._search(request, first, None), NEXT_SLOTS))

    def _search(
        self, request: SlotRequest, first: date | None, last: date | None
    ) -> Iterator[Slot]:
        now = self.clock()
        with self.sessions() as db:
            calendar = _require_bookable(db.get(Calendar, request.calendar_id), request.blocks)
            resources = db.scalars(
                select(Resource).where(
                    Resource.id.in_(calendar.resource_ids), Resource.is_active.is_(True)
                )
            ).all()
            if request.resource_id is not None:
                resources = [item for item in resources if item.id == request.resource_id]
                if not resources:
                    raise AppError(404, "NOT_FOUND", "No encontrado")
            if request.booking_id is not None:
                # Ignorar una reserva ajena revelaría su horario.
                require_visible(db, request.booking_id, request.actor)
            since = max(first or date.min, now.date() - ONE_DAY)
            limit = last or now.date() + timedelta(days=calendar.max_advance_days + 1)
            agenda = _load_agenda(
                db, [item.id for item in resources], since, max(since, limit), request.booking_id
            )
        rules = _rules(calendar, request.blocks, now, request.actor, bounded=last is None)

        def resource_slots(resource: Resource) -> Iterator[Slot]:
            name = agenda.timezone(resource)
            timezone = ZoneInfo(name)
            found = find_slots(
                weekly_windows(resource),
                timezone,
                rules,
                since,
                limit,
                agenda.blocked(resource),
                agenda.busy.get(resource.id, ()),
            )
            for start, end in found:
                yield Slot(resource.id, name, start.astimezone(timezone), end.astimezone(timezone))

        # A igual hora, decide el orden de los recursos: `merge` respeta el de entrada.
        ordered = sorted(
            resources, key=lambda item: (item.name.casefold(), item.location or "", item.id)
        )
        return merge(*map(resource_slots, ordered), key=lambda slot: slot.start_at)
