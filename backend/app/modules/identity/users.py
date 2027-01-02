"""Administración de usuarios (RF-03)."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.core.search import contains_word
from app.modules.identity.application import clear_locks, revoke_sessions, set_password
from app.modules.identity.audit import Action, record
from app.modules.identity.domain import Role
from app.modules.identity.infrastructure import (
    CustomRole,
    User,
    hash_password,
    new_temporary_password,
)


@dataclass(frozen=True)
class UserChanges:
    """Solo se aplican los valores distintos de None."""

    username: str | None = None
    full_name: str | None = None
    role: Role | None = None
    is_active: bool | None = None
    custom_role_id: uuid.UUID | None = None


class UserStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    LOCKED = "locked"


def _custom_role(db: Session, role: Role, role_id: uuid.UUID | None) -> CustomRole | None:
    """El rol propio que corresponde, o None si es uno del sistema."""
    if role is not Role.CUSTOM:
        return None
    # Bloqueado: no se puede borrar mientras se asigna.
    found = db.get(CustomRole, role_id, with_for_update={"read": True}) if role_id else None
    if found is None:
        raise AppError(422, "VALIDATION_ERROR", "Elija un rol que exista")
    return found


@dataclass(frozen=True)
class UserService:
    sessions: SessionFactory
    clock: Clock

    def list(
        self,
        limit: int,
        offset: int,
        text: str = "",
        role: Role | None = None,
        custom_role_id: uuid.UUID | None = None,
        status: UserStatus | None = None,
    ) -> tuple[Sequence[User], int]:
        found: list[ColumnElement[bool]] = [
            contains_word(User.full_name, word) | contains_word(User.username, word)
            for word in text.split()
        ]
        if role:
            found.append(User.role == role)
        if custom_role_id:
            found.append(User.custom_role_id == custom_role_id)
        if status is UserStatus.LOCKED:
            now = self.clock()
            found.append((User.locked_until > now) | (User.origin_locked_until > now))
        elif status:
            found.append(User.is_active == (status is UserStatus.ACTIVE))
        with self.sessions() as db:
            total = db.scalar(select(func.count()).select_from(User).where(*found)) or 0
            query = select(User).where(*found).order_by(func.lower(User.full_name), User.id)
            return db.scalars(query.limit(limit).offset(offset)).all(), total

    def create(
        self, username: str, full_name: str, role: Role, custom_role_id: uuid.UUID | None = None
    ) -> tuple[User, str]:
        password = new_temporary_password()
        user = User(
            username=username,
            full_name=full_name,
            role=role,
            password_hash=hash_password(password),
            must_change_password=True,
        )
        with self.sessions.begin() as db:
            user.custom_role = _custom_role(db, role, custom_role_id)
            db.add(user)
            record(db, self.clock(), Action.USER_CREATED, user.username)
            db.flush()
            db.refresh(user)
            db.flush()
            db.refresh(user)
        return user, password

    def update(self, user_id: uuid.UUID, changes: UserChanges) -> User:
        with self.sessions.begin() as db:
            # Bloquear también a los administradores activos evita que dos cambios
            # simultáneos dejen la instancia sin ninguno (DR-42).
            locked = db.scalars(
                select(User)
                .where(or_(User.id == user_id, (User.role == Role.ADMIN) & User.is_active))
                .order_by(User.id)
                .with_for_update()
            ).all()
            user = next((item for item in locked if item.id == user_id), None)
            if user is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")

            access_before = (user.role, user.custom_role_id, user.is_active)
            for name, value in vars(changes).items():
                if value is not None and name != "custom_role_id":
                    setattr(user, name, value)
            if changes.role is not None or changes.custom_role_id is not None:
                role = Role(user.role)
                user.custom_role = _custom_role(
                    db, role, changes.custom_role_id or user.custom_role_id
                )
                user.custom_role_id = user.custom_role.id if user.custom_role else None
            if not any(item.role == Role.ADMIN and item.is_active for item in locked):
                raise AppError(409, "LAST_ADMIN", "Debe quedar al menos un administrador activo")
            if (user.role, user.custom_role_id, user.is_active) != access_before:
                revoke_sessions(db, user.id, self.clock())
            db.flush()
            db.refresh(user)
            return user

    def unlock(self, user_id: uuid.UUID) -> User:
        with self.sessions.begin() as db:
            user = db.get(User, user_id, with_for_update=True)
            if user is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            clear_locks(db, user)
            record(db, self.clock(), Action.USER_UNLOCKED, user.username)
            db.flush()
            db.refresh(user)
            return user

    def reset_password(self, user_id: uuid.UUID) -> str:
        password = new_temporary_password()
        with self.sessions.begin() as db:
            user = db.get(User, user_id, with_for_update=True)
            if user is None:
                raise AppError(404, "NOT_FOUND", "No encontrado")
            set_password(db, user, password, self.clock())
            user.must_change_password = True
        return password
