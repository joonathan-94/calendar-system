"""Registro de actividad (DR-54)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.orm import Session

from app.core.context import request_context
from app.core.database import SessionFactory
from app.core.search import contains_word
from app.modules.identity.domain import ACTIVITY_RETENTION
from app.modules.identity.infrastructure import AuditEvent, User


class Action(StrEnum):
    LOGIN = "login"
    LOGIN_FAILED = "login_failed"
    ACCOUNT_LOCKED = "account_locked"
    PASSWORD_CHANGED = "password_changed"
    SESSION_CLOSED = "session_closed"
    USER_CREATED = "user_created"
    USER_UPDATED = "user_updated"
    USER_UNLOCKED = "user_unlocked"
    PASSWORD_RESET = "password_reset"
    ROLE_CREATED = "role_created"
    ROLE_UPDATED = "role_updated"
    ROLE_DELETED = "role_deleted"
    SECURITY_UPDATED = "security_updated"
    COMPANY_UPDATED = "company_updated"
    CALENDAR_DEFAULTS_UPDATED = "calendar_defaults_updated"


def record(
    db: Session, now: datetime, action: Action, target: str | None = None, actor: User | None = None
) -> None:
    """Se guarda en la misma transacción que el cambio: no hay uno sin el otro."""
    context = request_context()
    db.add(
        AuditEvent(
            at=now,
            action=action,
            target=target,
            actor_user_id=actor.id if actor else context.actor_id,
            actor=actor.username if actor else context.actor,
            ip_address=context.ip,
        )
    )


def forget_old(db: Session, now: datetime) -> None:
    db.execute(delete(AuditEvent).where(AuditEvent.at < now - ACTIVITY_RETENTION))


@dataclass(frozen=True)
class ActivityService:
    sessions: SessionFactory

    def list(
        self, limit: int, offset: int, action: Action | None, text: str
    ) -> tuple[Sequence[AuditEvent], int]:
        found: list[ColumnElement[bool]] = [
            contains_word(AuditEvent.actor, word) | contains_word(AuditEvent.target, word)
            for word in text.split()
        ]
        if action:
            found.append(AuditEvent.action == action)
        with self.sessions() as db:
            total = db.scalar(select(func.count()).select_from(AuditEvent).where(*found)) or 0
            items = db.scalars(
                select(AuditEvent)
                .where(*found)
                .order_by(AuditEvent.at.desc(), AuditEvent.id.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        return items, total
