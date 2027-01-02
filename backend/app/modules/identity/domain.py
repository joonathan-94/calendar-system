"""Roles, permisos, contraseñas y vigencia de sesiones. Sin FastAPI ni SQLAlchemy."""

import hashlib
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from functools import cache
from pathlib import Path

MAX_FAILED_LOGINS = 5
LOCK_DURATION = timedelta(minutes=15)
LAST_SEEN_INTERVAL = timedelta(minutes=1)
PASSWORD_MIN_LENGTH = 12
PASSWORD_MAX_LENGTH = 128
USERNAME_RULE = (
    "use de 3 a 40 letras sin tilde o números, "
    "separados por punto, guion o guion bajo (ej. tony.soprano)"
)


class Role(StrEnum):
    ADMIN = "admin"
    SUPERVISOR = "supervisor"
    OPERATOR = "operator"
    REQUESTER = "requester"
    VIEWER = "viewer"


class Permission(StrEnum):
    SETTINGS_MANAGE = "settings.manage"
    USERS_MANAGE = "users.manage"
    CATALOG_MANAGE = "catalog.manage"
    AVAILABILITY_MANAGE = "availability.manage"
    CATALOG_READ = "catalog.read"
    SLOTS_READ = "slots.read"
    BOOKINGS_CREATE = "bookings.create"
    BOOKINGS_READ_ALL = "bookings.read_all"
    BOOKINGS_READ_OWN = "bookings.read_own"
    BOOKINGS_CHANGE_ALL = "bookings.change_all"
    BOOKINGS_CHANGE_OWN = "bookings.change_own"
    BOOKINGS_OVERRIDE_WINDOW = "bookings.override_window"
    BOOKINGS_CLOSE = "bookings.close"
    BOOKINGS_HISTORY = "bookings.history"
    DISPLAY_READ = "display.read"
    REPORTS_READ = "reports.read"


_REQUESTER = frozenset(
    {
        Permission.CATALOG_READ,
        Permission.SLOTS_READ,
        Permission.BOOKINGS_CREATE,
        Permission.BOOKINGS_READ_OWN,
        Permission.BOOKINGS_CHANGE_OWN,
    }
)
_OPERATOR = _REQUESTER | {
    Permission.BOOKINGS_READ_ALL,
    Permission.BOOKINGS_CHANGE_ALL,
    Permission.BOOKINGS_CLOSE,
    Permission.BOOKINGS_HISTORY,
    Permission.DISPLAY_READ,
}
_SUPERVISOR = _OPERATOR | {
    Permission.AVAILABILITY_MANAGE,
    Permission.BOOKINGS_OVERRIDE_WINDOW,
    Permission.REPORTS_READ,
}

# Única correspondencia rol -> permisos; el resto del código pregunta por permisos (docs/04).
ROLE_PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.ADMIN: frozenset(Permission),
    Role.SUPERVISOR: _SUPERVISOR,
    Role.OPERATOR: _OPERATOR,
    Role.REQUESTER: _REQUESTER,
    Role.VIEWER: frozenset({Permission.DISPLAY_READ}),
}


@dataclass(frozen=True)
class Actor:
    """Quién ejecuta un caso de uso y qué puede hacer."""

    id: uuid.UUID
    permissions: frozenset[Permission]

    def can(self, permission: Permission) -> bool:
        return permission in self.permissions


def normalize_username(username: str) -> str:
    return username.strip().lower()


def is_valid_username(username: str) -> bool:
    """De 3 a 40 letras sin tilde o números, separados por punto, guion o guion bajo."""
    return (
        3 <= len(username) <= 40
        and re.fullmatch(r"[a-z0-9]+(?:[._-][a-z0-9]+)*", username) is not None
    )


@cache
def _common_passwords() -> frozenset[str]:
    # Contraseñas filtradas de 12 o más caracteres, guardadas como SHA-256 en minúsculas.
    path = Path(__file__).with_name("common_passwords.sha256")
    return frozenset(path.read_text(encoding="ascii").split())


def password_problem(password: str) -> str | None:
    """Devuelve el motivo de rechazo, o None si la contraseña se acepta."""
    if len(password) < PASSWORD_MIN_LENGTH:
        return f"Debe tener al menos {PASSWORD_MIN_LENGTH} caracteres"
    if len(password) > PASSWORD_MAX_LENGTH:
        return f"Debe tener como máximo {PASSWORD_MAX_LENGTH} caracteres"
    digest = hashlib.sha256(password.lower().encode()).hexdigest()
    if len(set(password)) < 4 or digest in _common_passwords():
        return "Es demasiado común; elija otra"
    return None


@dataclass(frozen=True)
class SessionPolicy:
    ttl: timedelta
    idle: timedelta
    display_ttl: timedelta

    def expires_at(self, role: Role, now: datetime) -> datetime:
        return now + (self.display_ttl if role is Role.VIEWER else self.ttl)

    def is_idle(self, role: Role, last_seen_at: datetime, now: datetime) -> bool:
        # La sesión de pantalla no se cierra por inactividad.
        return role is not Role.VIEWER and now - last_seen_at >= self.idle
