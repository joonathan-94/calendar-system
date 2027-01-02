"""Reglas de seguridad y valores que se proponen al crear calendarios."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.modules.catalog.schemas import (
    AdvanceDays,
    Buffer,
    Duration,
    LeadMinutes,
    MaxBlocks,
)
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import SECURITY_LIMITS, Permission
from app.modules.settings.api import ServiceDep

CAN_CONFIGURE = Depends(require(Permission.SETTINGS_MANAGE))
router = APIRouter(prefix="/settings/security", tags=["security"], dependencies=[CAN_CONFIGURE])
defaults_router = APIRouter(prefix="/calendar-defaults", tags=["settings"])


def _limited(name: str) -> int:
    low, high = SECURITY_LIMITS[name]
    field: int = Field(ge=low, le=high)
    return field


class SecurityIn(StrictModel):
    password_min_length: int = _limited("password_min_length")
    max_failed_logins: int = _limited("max_failed_logins")
    lock_minutes: int = _limited("lock_minutes")
    session_idle_minutes: int = _limited("session_idle_minutes")
    session_ttl_hours: int = _limited("session_ttl_hours")
    display_session_days: int = _limited("display_session_days")


class SecurityOut(BaseModel):
    password_min_length: int
    max_failed_logins: int
    lock_minutes: int
    session_idle_minutes: int
    session_ttl_hours: int
    display_session_days: int


class CalendarDefaults(StrictModel):
    block_minutes: Duration = 30
    buffer_minutes: Buffer = 0
    max_blocks: MaxBlocks = 1
    change_window_minutes: LeadMinutes = 1440
    min_notice_minutes: LeadMinutes = 0
    max_advance_days: AdvanceDays = 90
    allow_no_show: bool = True
    day_flow_enabled: bool = True
    show_subject_on_display: bool = False


@router.get("")
def read_security(service: ServiceDep) -> SecurityOut:
    return SecurityOut.model_validate(service.get(), from_attributes=True)


@router.put("", dependencies=[Depends(require_csrf)])
def update_security(data: SecurityIn, service: ServiceDep) -> SecurityOut:
    company = service.update_security(data.model_dump())
    return SecurityOut.model_validate(company, from_attributes=True)


@defaults_router.get("", dependencies=[Depends(require(Permission.CATALOG_MANAGE))])
def read_calendar_defaults(service: ServiceDep) -> CalendarDefaults:
    return CalendarDefaults.model_validate(service.get().calendar_defaults or {})


@defaults_router.put("", dependencies=[CAN_CONFIGURE, Depends(require_csrf)])
def update_calendar_defaults(data: CalendarDefaults, service: ServiceDep) -> CalendarDefaults:
    service.update_calendar_defaults(data.model_dump())
    return data
