import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, joinedload

from app.core.context import request_context
from app.core.database import Clock, SessionFactory
from app.core.errors import AppError
from app.modules.identity.audit import Action, forget_old, record
from app.modules.identity.domain import (
    ACCOUNT_LOCK_FACTOR,
    LAST_SEEN_INTERVAL,
    ORIGIN_MAX_FAILURES,
    ORIGIN_WINDOW,
    USERNAME_RULE,
    Role,
    SecurityPolicy,
    is_valid_username,
    normalize_username,
    password_problem,
)
from app.modules.identity.infrastructure import (
    AuditEvent,
    LoginLock,
    User,
    UserSession,
    hash_password,
    hash_token,
    new_token,
    verify_password,
)
from app.modules.settings.domain import is_valid_timezone
from app.modules.settings.infrastructure import CompanySettings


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
    clock: Clock

    def login(
        self, username: str, password: str, ip_address: str | None, user_agent: str | None
    ) -> tuple[str, CurrentSession]:
        # La transacción termina antes de responder para conservar el conteo de fallos.
        with self.sessions.begin() as db:
            _slow_down(db, self.clock())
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
        company = db.get(CompanySettings, 1)
        policy = company.security if company else SecurityPolicy()
        user = _find_by_username(db, username)
        if user is None:
            verify_password(password, None)
            # Lo escrito no se guarda: a veces en ese campo va la contraseña.
            record(db, now, Action.LOGIN_FAILED)
            return None
        if not _check_password(db, user, password, now, policy) or not user.is_active:
            record(db, now, Action.LOGIN_FAILED, user.username)
            return None

        db.execute(delete(UserSession).where(UserSession.expires_at <= now))
        forget_old(db, now)
        token = new_token()
        session = UserSession(
            user=user,
            token_hash=hash_token(token),
            expires_at=policy.expires_at(Role(user.role), now),
            created_at=now,
            last_seen_at=now,
            ip_address=ip_address,
            user_agent=user_agent[:300] if user_agent else None,
        )
        user.last_login_at = now
        db.add(session)
        record(db, now, Action.LOGIN, actor=user)
        db.flush()
        db.refresh(user)
        return token, CurrentSession(session.id, session.expires_at, user, _company(db))

    def authenticate(self, token: str) -> CurrentSession | None:
        now = self.clock()
        with self.sessions.begin() as db:
            session = db.scalar(
                select(UserSession)
                .options(joinedload(UserSession.user))
                .where(UserSession.token_hash == hash_token(token))
            )
            if session is None:
                return None
            company = _company(db)
            if not _is_open(session, company.security, now):
                return None
            if now - session.last_seen_at >= LAST_SEEN_INTERVAL:
                session.last_seen_at = now
            return CurrentSession(session.id, session.expires_at, session.user, company)

    def logout(self, session_id: uuid.UUID) -> None:
        with self.sessions.begin() as db:
            db.execute(
                update(UserSession)
                .where(UserSession.id == session_id, UserSession.revoked_at.is_(None))
                .values(revoked_at=self.clock())
            )

    def list_sessions(self, user_id: uuid.UUID | None = None) -> list[UserSession]:
        """Las sesiones que hoy sirven para entrar, de una persona o de todas."""
        now = self.clock()
        query = (
            select(UserSession)
            .options(joinedload(UserSession.user))
            .where(UserSession.revoked_at.is_(None), UserSession.expires_at > now)
            .order_by(UserSession.last_seen_at.desc())
        )
        if user_id:
            query = query.where(UserSession.user_id == user_id)
        with self.sessions() as db:
            policy = _company(db).security
            return [item for item in db.scalars(query) if _is_open(item, policy, now)]

    def close_session(self, session_id: uuid.UUID, owner: uuid.UUID | None = None) -> None:
        now = self.clock()
        with self.sessions.begin() as db:
            session = db.get(UserSession, session_id, with_for_update=True)
            # Una sesión ajena no existe para quien solo administra las suyas.
            if session is None or (owner and session.user_id != owner):
                raise AppError(404, "NOT_FOUND", "No encontrado")
            if session.revoked_at is None:
                session.revoked_at = now
                record(db, now, Action.SESSION_CLOSED, session.user.username)

    def close_other_sessions(self, current: CurrentSession) -> None:
        now = self.clock()
        with self.sessions.begin() as db:
            revoke_sessions(db, current.user.id, now, current.session_id)
            record(db, now, Action.SESSION_CLOSED, current.user.username)

    def change_password(self, current: CurrentSession, password: str, new_password: str) -> None:
        now = self.clock()
        with self.sessions.begin() as db:
            user = db.scalars(
                select(User).where(User.id == current.user.id).with_for_update()
            ).one()
            policy = current.company.security
            verified = _check_password(db, user, password, now, policy)
            problem = password_problem(new_password, policy.password_min_length)
            if problem is None and password == new_password:
                problem = "Debe ser distinta de la actual"
            if verified and problem is None:
                set_password(db, user, new_password, now, keep_session=current.session_id)
                record(db, now, Action.PASSWORD_CHANGED, user.username)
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
        with self.sessions.begin() as db:
            company = db.get(CompanySettings, 1)
            policy = company.security if company else SecurityPolicy()
            if problem := password_problem(password, policy.password_min_length):
                raise IdentityError(f"Contraseña rechazada: {problem}")
            user = _find_by_username(db, username)
            if user is None or user.role != Role.ADMIN:
                raise IdentityError("No existe un administrador con ese nombre de usuario")
            user.is_active = True
            set_password(db, user, password, self.clock())
            record(db, self.clock(), Action.PASSWORD_RESET, user.username)


def _company(db: Session) -> CompanySettings:
    return db.get_one(CompanySettings, 1)


def _find_by_username(db: Session, username: str) -> User | None:
    return db.scalar(
        select(User).where(User.username == normalize_username(username)).with_for_update()
    )


def _slow_down(db: Session, now: datetime) -> None:
    ip = request_context().ip
    if ip is None:
        return
    failures = db.scalar(
        select(func.count())
        .select_from(AuditEvent)
        .where(
            AuditEvent.ip_address == ip,
            AuditEvent.at > now - ORIGIN_WINDOW,
            AuditEvent.action == Action.LOGIN_FAILED,
        )
    )
    if (failures or 0) >= ORIGIN_MAX_FAILURES:
        raise AppError(429, "TOO_MANY_ATTEMPTS", "Demasiados intentos; espere unos minutos")


def _is_open(session: UserSession, policy: SecurityPolicy, now: datetime) -> bool:
    role = Role(session.user.role)
    return (
        session.revoked_at is None
        and session.user.is_active
        and session.expires_at > now
        # Si la empresa acorta la duración, vale también para las sesiones ya abiertas.
        and policy.expires_at(role, session.created_at) > now
        and not policy.is_idle(role, session.last_seen_at, now)
    )


def _check_password(
    db: Session, user: User, password: str, now: datetime, policy: SecurityPolicy
) -> bool:
    """Verifica y cuenta los fallos. La fila del usuario debe estar bloqueada."""
    matches = verify_password(password, user.password_hash)
    origin = request_context().ip or ""
    lock = db.get(LoginLock, (user.id, origin))
    if user.locked_until is not None and user.locked_until > now:
        return False
    if lock and lock.locked_until is not None and lock.locked_until > now:
        return False
    if matches:
        user.failed_login_count = 0
        user.locked_until = None
        if lock:
            db.delete(lock)
        return True
    if lock is None:
        lock = LoginLock(user_id=user.id, origin=origin, failures=0)
        db.add(lock)
    lock.failures += 1
    if lock.failures >= policy.max_failed_logins:
        lock.failures = 0
        lock.locked_until = now + policy.lock_duration
        record(db, now, Action.ACCOUNT_LOCKED, user.username)
    user.failed_login_count += 1
    if user.failed_login_count >= policy.max_failed_logins * ACCOUNT_LOCK_FACTOR:
        user.failed_login_count = 0
        user.locked_until = now + policy.lock_duration
        record(db, now, Action.ACCOUNT_LOCKED, user.username)
    return False


def clear_locks(db: Session, user: User) -> None:
    user.failed_login_count = 0
    user.locked_until = None
    db.execute(delete(LoginLock).where(LoginLock.user_id == user.id))


def set_password(
    db: Session,
    user: User,
    password: str,
    now: datetime,
    keep_session: uuid.UUID | None = None,
) -> None:
    user.password_hash = hash_password(password)
    user.must_change_password = False
    clear_locks(db, user)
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
