"""Administración de calendarios y recursos (RF-05, RF-06)."""

import uuid
from collections.abc import Mapping, Sequence, Set
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import SessionFactory
from app.core.errors import AppError
from app.modules.catalog.domain import leaves_bookable_time
from app.modules.catalog.infrastructure import Calendar, CalendarResource, Resource


@dataclass(frozen=True)
class CatalogService:
    sessions: SessionFactory

    def list_calendars(self, limit: int, offset: int) -> tuple[Sequence[Calendar], int]:
        with self.sessions() as db:
            return _page(db, Calendar, limit, offset)

    def create_calendar(self, values: Mapping[str, object]) -> Calendar:
        with self.sessions.begin() as db:
            return _save(db, Calendar(**values))

    def update_calendar(self, calendar_id: uuid.UUID, changes: Mapping[str, object]) -> Calendar:
        with self.sessions.begin() as db:
            calendar = _lock(db, Calendar, calendar_id)
            for name, value in changes.items():
                setattr(calendar, name, value)
            return _save(db, calendar)

    def set_resources(self, calendar_id: uuid.UUID, resource_ids: Set[uuid.UUID]) -> Calendar:
        """Deja activas exactamente estas asociaciones; las demás se desactivan (docs/06)."""
        with self.sessions.begin() as db:
            calendar = _lock(db, Calendar, calendar_id)
            known = db.scalars(select(Resource.id).where(Resource.id.in_(resource_ids))).all()
            if len(known) != len(resource_ids):
                raise AppError(404, "NOT_FOUND", "No encontrado")
            for link in calendar.links:
                link.is_active = link.resource_id in resource_ids
            for resource_id in resource_ids - {link.resource_id for link in calendar.links}:
                calendar.links.append(CalendarResource(resource_id=resource_id, is_active=True))
            return _save(db, calendar)

    def list_resources(self, limit: int, offset: int) -> tuple[Sequence[Resource], int]:
        with self.sessions() as db:
            return _page(db, Resource, limit, offset)

    def create_resource(self, values: Mapping[str, object]) -> Resource:
        with self.sessions.begin() as db:
            return _save(db, Resource(**values))

    def update_resource(self, resource_id: uuid.UUID, changes: Mapping[str, object]) -> Resource:
        with self.sessions.begin() as db:
            resource = _lock(db, Resource, resource_id)
            for name, value in changes.items():
                setattr(resource, name, value)
            return _save(db, resource)


def _page[T: (Calendar, Resource)](
    db: Session, model: type[T], limit: int, offset: int
) -> tuple[Sequence[T], int]:
    total = db.scalar(select(func.count()).select_from(model)) or 0
    query = select(model).order_by(func.lower(model.name), model.id)
    return db.scalars(query.limit(limit).offset(offset)).all(), total


def _lock[T: (Calendar, Resource)](db: Session, model: type[T], item_id: uuid.UUID) -> T:
    item = db.get(model, item_id, with_for_update=True)
    if item is None:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    return item


def _save[T: (Calendar, Resource)](db: Session, item: T) -> T:
    if isinstance(item, Calendar) and not leaves_bookable_time(
        item.min_notice_minutes, item.max_advance_days
    ):
        raise AppError(
            422, "CALENDAR_RANGE_INVALID", "La anticipación mínima supera el plazo para reservar"
        )
    db.add(item)
    db.flush()
    db.refresh(item)
    return item
