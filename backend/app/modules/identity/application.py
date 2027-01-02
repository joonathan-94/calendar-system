import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session, joinedload

from app.core.config import Settings
from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.identity.domain import (
    LAST_SEEN_INTERVAL,
    LOCK_DURATION,
    MAX_FAILED_LOGINS,
    USERNAME_RULE,
    Role,
    SessionPolicy,
    is_valid_username,
    normalize_username,
    password_problem,
)
from app.modules.identity.infrastructure import (
    User,
    UserSession,
    hash_password,
    hash_token,
    new_token,
    verify_password,
)
from app.modules.settings.domain import is_valid_timezone
from app.modules.settings.infrastructure import CompanySettings


def build_session_policy(settings: Settings) -> SessionPolicy:
    return SessionPolicy(
        ttl=timedelta(hours=settings.session_ttl_hours),
        idle=timedelta(minutes=settings.session_idle_minutes),
        display_ttl=timedelta(days=settings.display_session_ttl_days),
    )


class IdentityError(Exception):
    """Operación de línea de comandos rechazada; el mensaje se muestra a la persona."""


@dataclass(frozen=True)
class CurrentSession:
    session_id: uuid.UUID
    expires_at: datetime
    user: User
    company: CompanySettings


@dataclass(frozen=True)
class IdentityService:
    sessions: SessionFactory
    policy: SessionPolicy
    clock: Clock

    def login(
        self, username: str, password: str, ip_address: str | None, user_agent: str | None
    ) -> tuple[str, CurrentSession]:
        # La transacción termina antes de responder para conservar el conteo de fallos.
        with self.sessions.begin() as db:
            result = self._login(db, username, password, ip_address, user_agent)
        if result is None:
            raise AppError(401, "INVALID_CREDENTIALS", "Usuario o contraseña incorrectos")
        return result

    def _login(
        self,
        db: Session,
        username: str,
        password: str,
        ip_address: str | None,
        user_agent: str | None,
    ) -> tuple[str, CurrentSession] | None:
        now = self.clock()
        user = _find_by_username(db, username)
        if user is None:
            verify_password(password, None)
            return None
        if not _check_password(user, password, now) or not user.is_active:
            return None

        db.execute(delete(UserSession).where(UserSession.expires_at <= now))
        token = new_token()
        session = UserSession(
            user=user,
            token_hash=hash_token(token),
            expires_at=self.policy.expires_at(Role(user.role), now),
            last_seen_at=now,
            ip_address=ip_address,
            user_agent=user_agent[:300] if user_agent else None,
        )
        user.last_login_at = now
        db.add(session)
        db.flush()
        return token, CurrentSession(session.id, session.expires_at, user, _company(db))

    def authenticate(self, token: str) -> CurrentSession | None:
        now = self.clock()
        with self.sessions.begin() as db:
            session = db.scalar(
                select(UserSession)
                .options(joinedload(UserSession.user))
                .where(UserSession.token_hash == hash_token(token))
            )
            if (
                session is None
                or session.revoked_at is not None
                or session.expires_at <= now
                or not session.user.is_active
                or self.policy.is_idle(Role(session.user.role), session.last_seen_at, now)
            ):
                return None
            if now - session.last_seen_at >= LAST_SEEN_INTERVAL:
                session.last_seen_at = now
            return CurrentSession(session.id, session.expires_at, session.user, _company(db))

    def logout(self, session_id: uuid.UUID) -> None:
        with self.sessions.begin() as db:
            db.execute(
                update(UserSession)
                .where(UserSession.id == session_id, UserSession.revoked_at.is_(None))
                .values(revoked_at=self.clock())
            )

    def change_password(self, current: CurrentSession, password: str, new_password: str) -> None:
        now = self.clock()
        with self.sessions.begin() as db:
            user = db.scalars(
                select(User).where(User.id == current.user.id).with_for_update()
            ).one()
            verified = _check_password(user, password, now)
            problem = password_problem(new_password)
            if problem is None and password == new_password:
                problem = "Debe ser distinta de la actual"
            if verified and problem is None:
                set_password(db, user, new_password, now, keep_session=current.session_id)
        if not verified:
            raise AppError(422, "CURRENT_PASSWORD_INVALID", "La contraseña actual no es correcta")
        if problem:
            raise AppError(422, "PASSWORD_REJECTED", problem)

    def initialize(
        self, company_name: str, timezone: str, full_name: str, username: str, password: str
    ) -> None:
        username = normalize_username(username)
        if not company_name.strip() or not full_name.strip():
            raise IdentityError("El nombre de la empresa y el del administrador son obligatorios")
        if not is_valid_timezone(timezone):
            raise IdentityError(f"Zona horaria desconocida: {timezone}")
        if not is_valid_username(username):
            raise IdentityError(f"Nombre de usuario no válido: {USERNAME_RULE}")
        if problem := password_problem(password):
            raise IdentityError(f"Contraseña rechazada: {problem}")
        with self.sessions.begin() as db:
            if db.get(CompanySettings, 1) is not None:
                raise IdentityError("La instancia ya está inicializada")
            db.add(CompanySettings(name=company_name.strip(), timezone=timezone))
            db.add(
                User(
                    username=username,
                    full_name=full_name.strip(),
                    password_hash=hash_password(password),
                    role=Role.ADMIN,
                )
            )

    def recover_admin(self, username: str, password: str) -> None:
        if problem := password_problem(password):
            raise IdentityError(f"Contraseña rechazada: {problem}")
        with self.sessions.begin() as db:
            user = _find_by_username(db, username)
            if user is None or user.role != Role.ADMIN:
                raise IdentityError("No existe un administrador con ese nombre de usuario")
            user.is_active = True
            set_password(db, user, password, self.clock())


def _company(db: Session) -> CompanySettings:
    return db.get_one(CompanySettings, 1)


def _find_by_username(db: Session, username: str) -> User | None:
    return db.scalar(
        select(User).where(User.username == normalize_username(username)).with_for_update()
    )


def _check_password(user: User, password: str, now: datetime) -> bool:
    """Verifica y cuenta los fallos. La fila del usuario debe estar bloqueada."""
    matches = verify_password(password, user.password_hash)
    if user.locked_until is not None and user.locked_until > now:
        return False
    if matches:
        user.failed_login_count = 0
        user.locked_until = None
        return True
    user.failed_login_count += 1
    if user.failed_login_count >= MAX_FAILED_LOGINS:
        user.failed_login_count = 0
        user.locked_until = now + LOCK_DURATION
    return False


def set_password(
    db: Session,
    user: User,
    password: str,
    now: datetime,
    keep_session: uuid.UUID | None = None,
) -> None:
    user.password_hash = hash_password(password)
    user.must_change_password = False
    user.failed_login_count = 0
    user.locked_until = None
    revoke_sessions(db, user.id, now, keep_session)


def revoke_sessions(
    db: Session, user_id: uuid.UUID, now: datetime, keep: uuid.UUID | None = None
) -> None:
    query = update(UserSession).where(
        UserSession.user_id == user_id, UserSession.revoked_at.is_(None)
    )
    if keep:
        query = query.where(UserSession.id != keep)
    db.execute(query.values(revoked_at=now))
