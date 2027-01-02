"""Consulta de cupos de un calendario (RF-10, RF-26)."""

import uuid
from collections.abc import Iterator, Sequence, Set
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from heapq import merge
from itertools import islice
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.domain import WeeklyWindow
from app.modules.availability.infrastructure import AvailabilityBlock
from app.modules.availability.slots import BlockedDays, SlotRules, find_slots
from app.modules.catalog.infrastructure import Calendar, Resource
from app.modules.identity.domain import Permission
from app.modules.settings.infrastructure import CompanySettings

MAX_RANGE_DAYS = 31
NEXT_SLOTS = 5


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
    permissions: Set[Permission]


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
            calendar = db.get(Calendar, request.calendar_id)
            if calendar is None or not calendar.is_active:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            if request.blocks > calendar.max_blocks:
                raise AppError(422, "VALIDATION_ERROR", "Supera el máximo de bloques")
            resources = db.scalars(
                select(Resource).where(
                    Resource.id.in_(calendar.resource_ids), Resource.is_active.is_(True)
                )
            ).all()
            if request.resource_id is not None:
                resources = [item for item in resources if item.id == request.resource_id]
                if not resources:
                    raise AppError(404, "NOT_FOUND", "No encontrado")
            # Un día antes: la fecha local del recurso puede ir detrás de la fecha UTC.
            since = now.date() - timedelta(days=1)
            blocks = db.scalars(
                select(AvailabilityBlock).where(
                    AvailabilityBlock.ends_on >= since,
                    or_(
                        AvailabilityBlock.resource_id.is_(None),
                        AvailabilityBlock.resource_id.in_([item.id for item in resources]),
                    ),
                )
            ).all()
            company_timezone = db.get_one(CompanySettings, 1).timezone

        # DR-38: la anticipación y el plazo no rigen para quien resuelve excepciones.
        exempt = Permission.BOOKINGS_OVERRIDE_WINDOW in request.permissions
        rules = SlotRules(
            block=timedelta(minutes=calendar.block_minutes),
            blocks=request.blocks,
            step_minutes=calendar.slot_step_minutes,
            buffer=timedelta(minutes=calendar.buffer_minutes),
            now=now,
            min_notice=timedelta(minutes=0 if exempt else calendar.min_notice_minutes),
            max_advance_days=None if exempt and last else calendar.max_advance_days,
            allow_ongoing=Permission.BOOKINGS_CLOSE in request.permissions,
        )
        limit = last or now.date() + timedelta(days=calendar.max_advance_days + 1)

        def resource_slots(resource: Resource) -> Iterator[Slot]:
            name = resource.timezone or company_timezone
            timezone = ZoneInfo(name)
            found = find_slots(
                windows=[
                    WeeklyWindow(rule.weekday, rule.start_minute, rule.end_minute)
                    for rule in resource.rules
                ],
                timezone=timezone,
                rules=rules,
                first=first or since,
                last=limit,
                blocked=[
                    BlockedDays(item.starts_on, item.ends_on, item.start_minute, item.end_minute)
                    for item in blocks
                    if item.resource_id in (None, resource.id)
                ],
            )
            for start, end in found:
                yield Slot(resource.id, name, start.astimezone(timezone), end.astimezone(timezone))

        # A igual hora, decide el orden de los recursos: `merge` respeta el de entrada.
        ordered = sorted(
            resources, key=lambda item: (item.name.casefold(), item.location or "", item.id)
        )
        return merge(*map(resource_slots, ordered), key=lambda slot: slot.start_at)
