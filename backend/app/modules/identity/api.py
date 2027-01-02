import hmac
import uuid
from collections.abc import Callable
from ipaddress import ip_address
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from app import __version__
from app.core.config import Settings
from app.core.errors import AppError
from app.modules.identity.application import CurrentSession, IdentityService
from app.modules.identity.domain import ROLE_PERMISSIONS, Actor, Permission, Role
from app.modules.identity.infrastructure import csrf_token

router = APIRouter(prefix="/auth", tags=["auth"])


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginIn(StrictModel):
    username: str = Field(max_length=254)
    password: str = Field(max_length=1000)


class PasswordIn(StrictModel):
    current_password: str = Field(max_length=1000)
    new_password: str = Field(max_length=1000)


class UserOut(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    role: Role
    must_change_password: bool


class AffectedOut(BaseModel):
    """Se agrega a la respuesta de un cambio que puede dejar reservas sin atención (DR-36)."""

    affected: int = Field(description="Reservas confirmadas que este cambio dejó fuera")


class CompanyOut(BaseModel):
    name: str
    timezone: str


class MeOut(BaseModel):
    user: UserOut
    permissions: list[Permission]
    company: CompanyOut
    version: str
    csrf_token: str


def get_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def get_service(request: Request) -> IdentityService:
    service: IdentityService = request.app.state.identity
    return service


SettingsDep = Annotated[Settings, Depends(get_settings)]
ServiceDep = Annotated[IdentityService, Depends(get_service)]


def require_same_origin(request: Request, settings: SettingsDep) -> None:
    if request.headers.get("origin") != settings.public_origin:
        raise AppError(403, "CSRF_FAILED", "Origen no permitido")


def require_json(request: Request) -> None:
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type != "application/json":
        raise AppError(403, "CSRF_FAILED", "Tipo de contenido no permitido")


def current_session(request: Request, settings: SettingsDep, service: ServiceDep) -> CurrentSession:
    token = request.cookies.get(settings.session_cookie_name)
    session = service.authenticate(token) if token else None
    if session is None:
        raise AppError(401, "UNAUTHENTICATED", "Debe iniciar sesión")
    return session


SessionDep = Annotated[CurrentSession, Depends(current_session)]


def actor_of(session: CurrentSession) -> Actor:
    return Actor(session.user.id, ROLE_PERMISSIONS[Role(session.user.role)])


def require_csrf(request: Request, settings: SettingsDep, session: SessionDep) -> None:
    require_same_origin(request, settings)
    expected = csrf_token(settings.secret_key.get_secret_value(), session.session_id)
    received = request.headers.get("x-csrf-token", "")
    if not hmac.compare_digest(received.encode(), expected.encode()):
        raise AppError(403, "CSRF_FAILED", "Token de seguridad no válido")


def require(permission: Permission) -> Callable[[CurrentSession], None]:
    """Dependencia que exige un permiso y una contraseña definitiva."""

    def check(session: SessionDep) -> None:
        if session.user.must_change_password:
            raise AppError(403, "PASSWORD_CHANGE_REQUIRED", "Debe cambiar su contraseña")
        if permission not in ROLE_PERMISSIONS[Role(session.user.role)]:
            raise AppError(403, "FORBIDDEN", "No tiene permiso para esta acción")

    return check


def _me(current: CurrentSession, settings: Settings) -> MeOut:
    role = Role(current.user.role)
    return MeOut(
        user=UserOut.model_validate(current.user, from_attributes=True),
        permissions=sorted(ROLE_PERMISSIONS[role]),
        company=CompanyOut.model_validate(current.company, from_attributes=True),
        version=__version__,
        csrf_token=csrf_token(settings.secret_key.get_secret_value(), current.session_id),
    )


def _client_ip(request: Request) -> str | None:
    try:
        return str(ip_address(request.client.host)) if request.client else None
    except ValueError:
        return None


@router.post("/login", dependencies=[Depends(require_same_origin), Depends(require_json)])
def login(
    data: LoginIn, request: Request, response: Response, settings: SettingsDep, service: ServiceDep
) -> MeOut:
    token, current = service.login(
        data.username, data.password, _client_ip(request), request.headers.get("user-agent")
    )
    response.set_cookie(
        settings.session_cookie_name,
        token,
        max_age=int((current.expires_at - service.clock()).total_seconds()),
        path="/",
        secure=settings.session_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return _me(current, settings)


@router.get("/me")
def me(current: SessionDep, settings: SettingsDep) -> MeOut:
    return _me(current, settings)


@router.post("/logout", status_code=204, dependencies=[Depends(require_csrf)])
def logout(
    response: Response, current: SessionDep, settings: SettingsDep, service: ServiceDep
) -> None:
    service.logout(current.session_id)
    response.delete_cookie(
        settings.session_cookie_name,
        path="/",
        secure=settings.session_cookie_secure,
        httponly=True,
        samesite="lax",
    )


@router.post("/password", status_code=204, dependencies=[Depends(require_csrf)])
def change_password(data: PasswordIn, current: SessionDep, service: ServiceDep) -> None:
    service.change_password(current, data.current_password, data.new_password)
