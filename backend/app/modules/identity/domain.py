"""Roles, permisos, contraseñas y vigencia de sesiones. Sin FastAPI ni SQLAlchemy."""

import hashlib
import re
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from functools import cache
from pathlib import Path

# Con fallos desde muchos orígenes se bloquea la cuenta entera, no solo uno.
ACCOUNT_LOCK_FACTOR = 4
# Freno a quien prueba muchas cuentas desde el mismo equipo.
ORIGIN_MAX_FAILURES = 30
ORIGIN_WINDOW = timedelta(minutes=15)
ACTIVITY_RETENTION = timedelta(days=180)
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
    CUSTOM = "custom"
    """Un rol creado por la empresa; sus permisos están en la base (DR-51)."""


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


# Solo el administrador: quien pudiera darlos podría darse cualquier permiso.
RESERVED_PERMISSIONS = frozenset({Permission.SETTINGS_MANAGE, Permission.USERS_MANAGE})
ASSIGNABLE_PERMISSIONS = frozenset(Permission) - RESERVED_PERMISSIONS

# Lo que cada permiso necesita para que sus pantallas funcionen.
PERMISSION_REQUIRES: dict[Permission, frozenset[Permission]] = {
    permission: frozenset(required)
    for permission, required in {
        Permission.CATALOG_MANAGE: {Permission.CATALOG_READ},
        Permission.AVAILABILITY_MANAGE: {Permission.CATALOG_READ, Permission.BOOKINGS_READ_ALL},
        Permission.SLOTS_READ: {Permission.CATALOG_READ},
        Permission.BOOKINGS_CREATE: {Permission.SLOTS_READ, Permission.BOOKINGS_READ_OWN},
        Permission.BOOKINGS_READ_OWN: {Permission.CATALOG_READ},
        Permission.BOOKINGS_CHANGE_OWN: {Permission.SLOTS_READ, Permission.BOOKINGS_READ_OWN},
        Permission.BOOKINGS_READ_ALL: {Permission.BOOKINGS_READ_OWN},
        Permission.BOOKINGS_CHANGE_ALL: {
            Permission.BOOKINGS_READ_ALL,
            Permission.BOOKINGS_CHANGE_OWN,
        },
        Permission.BOOKINGS_OVERRIDE_WINDOW: {Permission.BOOKINGS_CHANGE_ALL},
        Permission.BOOKINGS_CLOSE: {Permission.BOOKINGS_READ_ALL},
        Permission.BOOKINGS_HISTORY: {Permission.BOOKINGS_READ_ALL},
        Permission.REPORTS_READ: {Permission.BOOKINGS_READ_ALL},
    }.items()
}


def with_required(permissions: Iterable[Permission]) -> frozenset[Permission]:
    """Los permisos pedidos más todos los que necesitan."""
    result: set[Permission] = set()
    pending = list(permissions)
    while pending:
        permission = pending.pop()
        if permission not in result:
            result.add(permission)
            pending.extend(PERMISSION_REQUIRES.get(permission, ()))
    return frozenset(result)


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


def password_problem(password: str, min_length: int = PASSWORD_MIN_LENGTH) -> str | None:
    """Devuelve el motivo de rechazo, o None si la contraseña se acepta."""
    if len(password) < min_length:
        return f"Debe tener al menos {min_length} caracteres"
    if len(password) > PASSWORD_MAX_LENGTH:
        return f"Debe tener como máximo {PASSWORD_MAX_LENGTH} caracteres"
    digest = hashlib.sha256(password.lower().encode()).hexdigest()
    if len(set(password)) < 4 or digest in _common_passwords():
        return "Es demasiado común; elija otra"
    return None


@dataclass(frozen=True)
class SecurityPolicy:
    """Reglas de acceso de la empresa (DR-52). Los valores iniciales son los de fábrica."""

    password_min_length: int = PASSWORD_MIN_LENGTH
    max_failed_logins: int = 5
    lock_minutes: int = 15
    session_idle_minutes: int = 120
    session_ttl_hours: int = 12
    display_session_days: int = 30

    @property
    def lock_duration(self) -> timedelta:
        return timedelta(minutes=self.lock_minutes)

    def expires_at(self, role: Role, start: datetime) -> datetime:
        if role is Role.VIEWER:
            return start + timedelta(days=self.display_session_days)
        return start + timedelta(hours=self.session_ttl_hours)

    def is_idle(self, role: Role, last_seen_at: datetime, now: datetime) -> bool:
        # La sesión de pantalla no se cierra por inactividad.
        idle = timedelta(minutes=self.session_idle_minutes)
        return role is not Role.VIEWER and now - last_seen_at >= idle


# Lo mínimo y lo máximo que la empresa puede elegir: nunca se baja de un piso seguro.
SECURITY_LIMITS: dict[str, tuple[int, int]] = {
    "password_min_length": (PASSWORD_MIN_LENGTH, 64),
    "max_failed_logins": (3, 10),
    "lock_minutes": (5, 1440),
    "session_idle_minutes": (5, 480),
    "session_ttl_hours": (1, 24),
    "display_session_days": (1, 90),
}
