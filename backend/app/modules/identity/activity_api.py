"""Sesiones abiertas y registro de actividad."""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel

from app.core.search import NO_CONTROL
from app.modules.identity.api import ServiceDep, SessionDep, require, require_csrf
from app.modules.identity.audit import Action, ActivityService
from app.modules.identity.domain import Permission
from app.modules.identity.infrastructure import UserSession

own_router = APIRouter(prefix="/auth/sessions", tags=["auth"])
router = APIRouter(tags=["security"], dependencies=[Depends(require(Permission.USERS_MANAGE))])


class SessionOut(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    ip_address: str | None
    user_agent: str | None
    created_at: datetime
    last_seen_at: datetime
    current: bool


class SessionListOut(BaseModel):
    items: list[SessionOut]


class ActivityOut(BaseModel):
    id: int
    at: datetime
    action: Action
    actor: str | None
    target: str | None
    ip_address: str | None


class ActivityListOut(BaseModel):
    items: list[ActivityOut]
    total: int


def _sessions(items: list[UserSession], current: uuid.UUID) -> SessionListOut:
    return SessionListOut(
        items=[
            SessionOut(
                id=item.id,
                username=item.user.username,
                full_name=item.user.full_name,
                ip_address=str(item.ip_address) if item.ip_address else None,
                user_agent=item.user_agent,
                created_at=item.created_at,
                last_seen_at=item.last_seen_at,
                current=item.id == current,
            )
            for item in items
        ]
    )


@own_router.get("")
def list_own_sessions(current: SessionDep, service: ServiceDep) -> SessionListOut:
    return _sessions(service.list_sessions(current.user.id), current.session_id)


@own_router.delete("", status_code=204, dependencies=[Depends(require_csrf)])
def close_other_sessions(current: SessionDep, service: ServiceDep) -> None:
    service.close_other_sessions(current)


@own_router.delete("/{session_id}", status_code=204, dependencies=[Depends(require_csrf)])
def close_own_session(session_id: uuid.UUID, current: SessionDep, service: ServiceDep) -> None:
    service.close_session(session_id, current.user.id)


@router.get("/sessions")
def list_all_sessions(current: SessionDep, service: ServiceDep) -> SessionListOut:
    return _sessions(service.list_sessions(), current.session_id)


@router.delete("/sessions/{session_id}", status_code=204, dependencies=[Depends(require_csrf)])
def close_any_session(session_id: uuid.UUID, service: ServiceDep) -> None:
    service.close_session(session_id)


def get_activity(request: Request) -> ActivityService:
    service: ActivityService = request.app.state.activity
    return service


@router.get("/activity")
def list_activity(
    activity: Annotated[ActivityService, Depends(get_activity)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    action: Action | None = None,
    text: Annotated[str, Query(alias="q", max_length=120, pattern=NO_CONTROL)] = "",
) -> ActivityListOut:
    items, total = activity.list(limit, offset, action, text)
    return ActivityListOut(
        items=[
            ActivityOut(
                id=item.id,
                at=item.at,
                action=Action(item.action),
                actor=item.actor,
                target=item.target,
                ip_address=str(item.ip_address) if item.ip_address else None,
            )
            for item in items
        ],
        total=total,
    )
