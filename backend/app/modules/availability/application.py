"""Horario semanal de los recursos (RF-07)."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from app.core.database import SessionFactory
from app.core.errors import AppError
from app.modules.availability.domain import WeeklyWindow, has_touching_windows
from app.modules.availability.infrastructure import AvailabilityRule
from app.modules.catalog.infrastructure import Resource


@dataclass(frozen=True)
class AvailabilityService:
    sessions: SessionFactory

    def get(self, resource_id: uuid.UUID) -> Sequence[AvailabilityRule]:
        with self.sessions() as db:
            resource = db.get(Resource, resource_id)
            if resource is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            return resource.rules

    def replace(
        self, resource_id: uuid.UUID, windows: Sequence[WeeklyWindow]
    ) -> Sequence[AvailabilityRule]:
        if has_touching_windows(windows):
            raise AppError(409, "AVAILABILITY_RULE_OVERLAP", "Hay tramos superpuestos o contiguos")
        with self.sessions.begin() as db:
            # El bloqueo ordena dos reemplazos simultáneos del mismo horario.
            resource = db.get(Resource, resource_id, with_for_update=True)
            if resource is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            # Se borra antes de insertar: la base no admite superposiciones ni por un instante.
            resource.rules.clear()
            db.flush()
            resource.rules = [AvailabilityRule(**window._asdict()) for window in sorted(windows)]
            return resource.rules
