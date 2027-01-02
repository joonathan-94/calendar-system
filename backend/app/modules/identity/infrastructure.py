import hashlib
import hmac
import secrets
import uuid
from datetime import datetime

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    LargeBinary,
    Text,
    func,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, INET
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.core.database import Base, TimestampMixin
from app.modules.identity.domain import ROLE_PERMISSIONS, Permission, Role

_ROLES_SQL = ", ".join(f"'{role}'" for role in Role)


class CustomRole(TimestampMixin, Base):
    __tablename__ = "custom_roles"
    __table_args__ = (Index("uq_custom_roles_name", text("lower(name)"), unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str]
    description: Mapped[str | None]
    permissions: Mapped[list[str]] = mapped_column(ARRAY(Text))


class LoginLock(Base):
    """Fallos de una cuenta desde un mismo origen (DR-53)."""

    __tablename__ = "login_locks"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    origin: Mapped[str] = mapped_column(primary_key=True)
    failures: Mapped[int] = mapped_column(default=0)
    locked_until: Mapped[datetime | None]


class AuditEvent(Base):
    """Registro de actividad (DR-54). No guarda contraseñas ni datos de reservas."""

    __tablename__ = "audit_events"
    __table_args__ = (
        Index("ix_audit_events_at", "at"),
        Index("ix_audit_events_ip_address_at", "ip_address", "at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime]
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    actor: Mapped[str | None]
    action: Mapped[str]
    target: Mapped[str | None]
    ip_address: Mapped[str | None] = mapped_column(INET)


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(f"role IN ({_ROLES_SQL})", name="role"),
        CheckConstraint("username = lower(username)", name="username_lowercase"),
        CheckConstraint("(role = 'custom') = (custom_role_id IS NOT NULL)", name="custom_role"),
        Index("ix_users_custom_role_id", "custom_role_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(unique=True)
    full_name: Mapped[str]
    password_hash: Mapped[str]
    role: Mapped[str]
    is_active: Mapped[bool] = mapped_column(default=True)
    must_change_password: Mapped[bool] = mapped_column(default=False)
    failed_login_count: Mapped[int] = mapped_column(default=0)
    locked_until: Mapped[datetime | None]
    custom_role_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("custom_roles.id"))
    last_login_at: Mapped[datetime | None]

    # El bloqueo más largo entre sus orígenes; llega en la misma consulta que el usuario.
    origin_locked_until: Mapped[datetime | None] = column_property(
        select(func.max(LoginLock.locked_until))
        .where(LoginLock.user_id == id)
        .correlate_except(LoginLock)
        .scalar_subquery()
    )

    # Se carga aparte: un JOIN externo impediría bloquear la fila del usuario.
    custom_role: Mapped[CustomRole | None] = relationship(lazy="selectin")

    @property
    def permissions(self) -> frozenset[Permission]:
        if self.custom_role is None:
            return ROLE_PERMISSIONS.get(Role(self.role), frozenset())
        return frozenset(Permission(value) for value in self.custom_role.permissions)

    @property
    def role_name(self) -> str | None:
        """Solo los roles propios tienen nombre; los demás los pone la interfaz."""
        return self.custom_role.name if self.custom_role else None


class UserSession(Base):
    __tablename__ = "sessions"
    __table_args__ = (
        Index("ix_sessions_user_id", "user_id"),
        Index("ix_sessions_expires_at", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    token_hash: Mapped[bytes] = mapped_column(LargeBinary, unique=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime]
    last_seen_at: Mapped[datetime]
    revoked_at: Mapped[datetime | None]
    ip_address: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None]

    user: Mapped[User] = relationship()


_hasher = PasswordHasher()
# Se verifica cuando el usuario no existe, para que la respuesta demore lo mismo.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def new_temporary_password() -> str:
    """16 caracteres sin letras o números que se confundan al dictarlos."""
    alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
    groups = ("".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(4))
    return "-".join(groups)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def csrf_token(secret_key: str, session_id: uuid.UUID) -> str:
    return hmac.new(secret_key.encode(), session_id.bytes, hashlib.sha256).hexdigest()
