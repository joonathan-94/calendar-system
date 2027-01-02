"""Reservas confirmadas que quedaron fuera de disponibilidad (DR-36, docs/07 §6)."""

import uuid
from collections.abc import Callable, Collection
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.availability.slot_search import ONE_DAY, Agenda, load_blocks, weekly_windows
from app.modules.availability.slots import Interval, is_covered
from app.modules.bookings.infrastructure import Booking
from app.modules.catalog.infrastructure import Resource
from app.modules.settings.infrastructure import CompanySettings


def affected_bookings(
    db: Session,
    now: datetime,
    resource_ids: Collection[uuid.UUID] | None = None,
    *,
    until: datetime | None = None,
) -> set[uuid.UUID]:
    """Las que aún no comienzan y ya no caben en el horario, o tocan un bloqueo.

    No se exige la grilla: cambiar el paso o la duración no deja mal a una reserva (DR-10).
    """
    query = (
        select(Booking.id, Booking.resource_id, Booking.start_at, Booking.end_at)
        .where(Booking.status == "confirmed", Booking.start_at > now)
        .order_by(Booking.start_at)
    )
    if resource_ids is not None:
        query = query.where(Booking.resource_id.in_(resource_ids))
    if until is not None:
        query = query.where(Booking.start_at < until)
    bookings = db.execute(query).all()
    if not bookings:
        return set()
    used = {item.resource_id for item in bookings}
    resources = {
        item.id: item
        for item in db.scalars(
            select(Resource).where(Resource.id.in_(used)).execution_options(populate_existing=True)
        )
    }
    # Un día extra por lado: la fecha local del recurso puede diferir de la fecha UTC.
    last = bookings[-1].start_at.date() + ONE_DAY
    blocks = load_blocks(db, used, now.date() - ONE_DAY, last)
    agenda = Agenda(db.get_one(CompanySettings, 1).timezone, blocks, busy={})
    rules = {
        key: (weekly_windows(item), ZoneInfo(agenda.timezone(item)), agenda.blocked(item))
        for key, item in resources.items()
        if item.is_active
    }
    return {
        item.id
        for item in bookings
        if item.resource_id not in rules
        or not is_covered(Interval(item.start_at, item.end_at), *rules[item.resource_id])
    }


def count_newly_affected(
    db: Session, now: datetime, resource_ids: Collection[uuid.UUID], change: Callable[[], None]
) -> int:
    """Aplica un cambio y cuenta solo las reservas que ese cambio dejó fuera.

    Los recursos ya deben estar bloqueados: así una reserva simultánea se rechaza o se cuenta.
    """
    before = affected_bookings(db, now, resource_ids)
    change()
    db.flush()
    return len(affected_bookings(db, now, resource_ids) - before)
