from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, StringConstraints

from app.core.errors import AppError
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import Permission
from app.modules.settings.branding import Branding, BrandingService
from app.modules.settings.domain import (
    LOGIN_MESSAGE_MAX_LENGTH,
    MAX_ASSET_BYTES,
    AssetKind,
    ThemeChoice,
)

# Sin sesión: la pantalla de ingreso necesita la marca.
public_router = APIRouter(prefix="/branding", tags=["branding"])
router = APIRouter(
    prefix="/settings/branding",
    tags=["branding"],
    dependencies=[Depends(require(Permission.SETTINGS_MANAGE))],
)

IMAGE_BODY: dict[str, Any] = {
    "requestBody": {
        "required": True,
        "content": {
            content_type: {"schema": {"type": "string", "format": "binary"}}
            for content_type in ("image/png", "image/jpeg", "image/webp")
        },
    }
}


class BrandingOut(BaseModel):
    name: str | None
    accent_color: str | None
    default_theme: ThemeChoice
    login_message: str | None
    logo_light_url: str | None
    logo_dark_url: str | None
    icon_url: str | None


class BrandingSettingsOut(BrandingOut):
    show_logo_on_display: bool


class BrandingUpdateIn(StrictModel):
    """Solo cambia lo enviado; `null` en color o mensaje vuelve al valor base."""

    accent_color: (
        Annotated[str, StringConstraints(to_lower=True, pattern=r"^#[0-9a-fA-F]{6}$")] | None
    ) = None
    default_theme: ThemeChoice = ThemeChoice.SYSTEM
    login_message: (
        Annotated[
            str, StringConstraints(strip_whitespace=True, max_length=LOGIN_MESSAGE_MAX_LENGTH)
        ]
        | None
    ) = None
    show_logo_on_display: bool = True


def get_branding(request: Request) -> BrandingService:
    service: BrandingService = request.app.state.branding
    return service


ServiceDep = Annotated[BrandingService, Depends(get_branding)]


async def read_image(request: Request) -> bytes:
    """Lee el cuerpo sin superar el máximo, aunque la cabecera mienta sobre el tamaño."""
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_ASSET_BYTES:
            raise AppError(413, "ASSET_TOO_LARGE", "La imagen supera los 512 KB")
    return bytes(data)


def _output(branding: Branding) -> BrandingSettingsOut:
    def url(kind: AssetKind) -> str | None:
        version = branding.asset_versions.get(kind)
        return f"/api/v1/branding/assets/{kind}?v={version}" if version else None

    return BrandingSettingsOut(
        name=branding.name,
        accent_color=branding.accent_color,
        default_theme=ThemeChoice(branding.default_theme),
        login_message=branding.login_message,
        show_logo_on_display=branding.show_logo_on_display,
        logo_light_url=url(AssetKind.LOGO_LIGHT),
        logo_dark_url=url(AssetKind.LOGO_DARK),
        icon_url=url(AssetKind.ICON),
    )


@public_router.get("")
def read_public_branding(service: ServiceDep) -> BrandingOut:
    return BrandingOut.model_validate(_output(service.get()).model_dump())


@public_router.get("/assets/{kind}", response_class=Response)
def read_asset(kind: AssetKind, service: ServiceDep, v: str = "") -> Response:
    asset = service.get_asset(kind)
    immutable = v == asset.sha256
    cache = "public, max-age=31536000, immutable" if immutable else "no-cache"
    return Response(asset.content, media_type=asset.content_type, headers={"Cache-Control": cache})


@router.get("")
def read_branding(service: ServiceDep) -> BrandingSettingsOut:
    return _output(service.get())


@router.patch("", dependencies=[Depends(require_csrf)])
def update_branding(data: BrandingUpdateIn, service: ServiceDep) -> BrandingSettingsOut:
    changes = data.model_dump(exclude_unset=True)
    if changes.get("login_message") == "":
        changes["login_message"] = None
    return _output(service.update(changes))


@router.delete("", dependencies=[Depends(require_csrf)])
def restore_branding(service: ServiceDep) -> BrandingSettingsOut:
    return _output(service.restore())


@router.put("/assets/{kind}", dependencies=[Depends(require_csrf)], openapi_extra=IMAGE_BODY)
def put_asset(
    kind: AssetKind, service: ServiceDep, data: Annotated[bytes, Depends(read_image)]
) -> BrandingSettingsOut:
    return _output(service.put_asset(kind, data))


@router.delete("/assets/{kind}", dependencies=[Depends(require_csrf)])
def delete_asset(kind: AssetKind, service: ServiceDep) -> BrandingSettingsOut:
    return _output(service.delete_asset(kind))
