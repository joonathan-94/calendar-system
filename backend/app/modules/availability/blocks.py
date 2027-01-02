"""Bloqueos: fechas sin atención de la empresa o de algunos recursos (RF-08, DR-35)."""

import uuid
from collections.abc import Sequence, Set
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.availability.affected import count_newly_affected
from app.modules.availability.infrastructure import AvailabilityBlock
from app.modules.availability.slots import BlockedDays
from app.modules.catalog.infrastructure import Resource


@dataclass(frozen=True)
class BlockService:
    sessions: SessionFactory
    clock: Clock

    def list(
        self, first: date | None, last: date | None, limit: int, offset: int
    ) -> tuple[Sequence[AvailabilityBlock], int]:
        """Los que tocan el rango pedido; sin rango, todos."""
        query = select(AvailabilityBlock)
        if first is not None:
            query = query.where(AvailabilityBlock.ends_on >= first)
        if last is not None:
            query = query.where(AvailabilityBlock.starts_on <= last)
        order = (AvailabilityBlock.starts_on, AvailabilityBlock.ends_on, AvailabilityBlock.id)
        with self.sessions() as db:
            total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
            return db.scalars(query.order_by(*order).limit(limit).offset(offset)).all(), total

    def create(
        self,
        days: BlockedDays,
        reason: str | None,
        resource_ids: Set[uuid.UUID] | None,
        created_by: uuid.UUID,
    ) -> tuple[Sequence[AvailabilityBlock], int]:
        """Un bloqueo por recurso, o uno solo para toda la empresa. Todo o nada.

        También devuelve cuántas reservas confirmadas dejó fuera (DR-36).
        """
        with self.sessions.begin() as db:
            # Orden fijo: una reserva no se valida contra un bloqueo a medio crear (docs/07 §3).
            query = select(Resource.id).order_by(Resource.id).with_for_update()
            if resource_ids is not None:
                query = query.where(Resource.id.in_(resource_ids))
            locked = db.scalars(query).all()
            if resource_ids is not None and len(locked) != len(resource_ids):
                raise AppError(404, "NOT_FOUND", "No encontrado")
            targets: Sequence[uuid.UUID | None] = [None] if resource_ids is None else locked
            items = [
                AvailabilityBlock(
                    **days._asdict(),
                    reason=reason,
                    resource_id=target,
                    created_by_user_id=created_by,
                )
                for target in targets
            ]
            affected = count_newly_affected(db, self.clock(), locked, lambda: db.add_all(items))
            return items, affected

    def delete(self, block_id: uuid.UUID) -> None:
        with self.sessions.begin() as db:
            item = db.get(AvailabilityBlock, block_id, with_for_update=True)
            if item is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            db.delete(item)
