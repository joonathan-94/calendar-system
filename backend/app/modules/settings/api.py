from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import AfterValidator, StringConstraints

from app.modules.identity.api import AffectedOut, CompanyOut, StrictModel, require, require_csrf
from app.modules.identity.domain import Permission
from app.modules.settings.application import SettingsService
from app.modules.settings.domain import is_valid_timezone

router = APIRouter(
    prefix="/settings",
    tags=["settings"],
    dependencies=[Depends(require(Permission.SETTINGS_MANAGE))],
)


def valid_timezone(value: str) -> str:
    if not is_valid_timezone(value):
        raise ValueError("Zona horaria desconocida")
    return value


class SettingsUpdateIn(StrictModel):
    name: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
        | None
    ) = None
    timezone: Annotated[str, AfterValidator(valid_timezone)] | None = None


class CompanySavedOut(CompanyOut, AffectedOut):
    pass


def get_company_settings(request: Request) -> SettingsService:
    service: SettingsService = request.app.state.company_settings
    return service


ServiceDep = Annotated[SettingsService, Depends(get_company_settings)]


@router.get("")
def read_settings(service: ServiceDep) -> CompanyOut:
    return CompanyOut.model_validate(service.get(), from_attributes=True)


@router.patch("", dependencies=[Depends(require_csrf)])
def update_settings(data: SettingsUpdateIn, service: ServiceDep) -> CompanySavedOut:
    company, affected = service.update(data.name, data.timezone)
    return CompanySavedOut(name=company.name, timezone=company.timezone, affected=affected)
