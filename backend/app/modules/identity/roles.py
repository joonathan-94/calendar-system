"""Roles propios de la empresa (RF-31, DR-51)."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import func, select

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.identity.application import revoke_sessions
from app.modules.identity.audit import Action, record
from app.modules.identity.domain import RESERVED_PERMISSIONS, Permission, with_required
from app.modules.identity.infrastructure import CustomRole, User


@dataclass(frozen=True)
class RoleData:
    name: str
    description: str | None
    permissions: frozenset[Permission]


def _stored(permissions: frozenset[Permission]) -> list[str]:
    complete = with_required(permissions)
    if complete & RESERVED_PERMISSIONS:
        raise AppError(422, "VALIDATION_ERROR", "Ese permiso es solo del administrador")
    return sorted(complete)


@dataclass(frozen=True)
class RoleService:
    sessions: SessionFactory
    clock: Clock

    def list(self) -> tuple[Sequence[CustomRole], dict[str, int], dict[uuid.UUID, int]]:
        """Los roles propios y cuántas personas tiene cada rol, propio o del sistema."""
        with self.sessions() as db:
            roles = db.scalars(select(CustomRole).order_by(func.lower(CustomRole.name))).all()
            counts = db.execute(
                select(User.role, User.custom_role_id, func.count()).group_by(
                    User.role, User.custom_role_id
                )
            ).all()
        system = {role: total for role, role_id, total in counts if role_id is None}
        custom = {role_id: total for _, role_id, total in counts if role_id is not None}
        return roles, system, custom

    def create(self, data: RoleData) -> CustomRole:
        role = CustomRole(
            name=data.name, description=data.description, permissions=_stored(data.permissions)
        )
        with self.sessions.begin() as db:
            db.add(role)
            record(db, self.clock(), Action.ROLE_CREATED, data.name)
        return role

    def update(self, role_id: uuid.UUID, data: RoleData) -> tuple[CustomRole, int]:
        permissions = _stored(data.permissions)
        with self.sessions.begin() as db:
            role = db.get(CustomRole, role_id, with_for_update=True)
            if role is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            users = db.scalars(select(User.id).where(User.custom_role_id == role_id)).all()
            # Cambiar lo que puede hacer una persona cierra sus sesiones (DR-43).
            if role.permissions != permissions:
                for user_id in users:
                    revoke_sessions(db, user_id, self.clock())
            role.name, role.description = data.name, data.description
            role.permissions = permissions
            record(db, self.clock(), Action.ROLE_UPDATED, data.name)
        return role, len(users)

    def delete(self, role_id: uuid.UUID) -> None:
        with self.sessions.begin() as db:
            role = db.get(CustomRole, role_id, with_for_update=True)
            if role is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            if db.scalar(select(User.id).where(User.custom_role_id == role_id).limit(1)):
                raise AppError(409, "ROLE_IN_USE", "Hay usuarios con este rol")
            record(db, self.clock(), Action.ROLE_DELETED, role.name)
            db.delete(role)
