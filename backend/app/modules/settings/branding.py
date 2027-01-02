"""Marca de la empresa (RF-28, DR-47)."""

import hashlib
from collections.abc import Mapping
from dataclasses import dataclass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import SessionFactory
from app.core.errors import AppError
from app.modules.settings.domain import AssetKind, ThemeChoice
from app.modules.settings.images import reencode
from app.modules.settings.infrastructure import BrandAsset, CompanySettings

DEFAULTS: Mapping[str, object] = {
    "accent_color": None,
    "default_theme": ThemeChoice.SYSTEM,
    "login_message": None,
    "show_logo_on_display": True,
}


@dataclass(frozen=True)
class Branding:
    name: str | None
    accent_color: str | None
    default_theme: str
    login_message: str | None
    show_logo_on_display: bool
    asset_versions: Mapping[str, str]


@dataclass(frozen=True)
class BrandingService:
    sessions: SessionFactory

    def get(self) -> Branding:
        with self.sessions() as db:
            return _read(db)

    def get_asset(self, kind: AssetKind) -> BrandAsset:
        with self.sessions() as db:
            asset = db.get(BrandAsset, kind)
        if asset is None:
            raise AppError(404, "NOT_FOUND", "No encontrado")
        return asset

    def update(self, changes: Mapping[str, object]) -> Branding:
        with self.sessions.begin() as db:
            company = _lock(db)
            for name in DEFAULTS.keys() & changes.keys():
                setattr(company, name, changes[name])
            db.flush()
            return _read(db)

    def restore(self) -> Branding:
        with self.sessions.begin() as db:
            company = _lock(db)
            for name, value in DEFAULTS.items():
                setattr(company, name, value)
            db.execute(delete(BrandAsset))
            db.flush()
            return _read(db)

    def put_asset(self, kind: AssetKind, data: bytes) -> Branding:
        image = reencode(data, kind)
        with self.sessions.begin() as db:
            _lock(db)
            db.merge(
                BrandAsset(
                    kind=kind,
                    content_type=image.content_type,
                    content=image.content,
                    sha256=hashlib.sha256(image.content).hexdigest(),
                )
            )
            db.flush()
            return _read(db)

    def delete_asset(self, kind: AssetKind) -> Branding:
        with self.sessions.begin() as db:
            _lock(db)
            db.execute(delete(BrandAsset).where(BrandAsset.kind == kind))
            return _read(db)


def _lock(db: Session) -> CompanySettings:
    return db.get_one(CompanySettings, 1, with_for_update=True)


def _read(db: Session) -> Branding:
    company = db.get(CompanySettings, 1)
    versions = {kind: sha for kind, sha in db.execute(select(BrandAsset.kind, BrandAsset.sha256))}
    if company is None:
        # Instancia sin inicializar: la pantalla de ingreso usa la apariencia base.
        return Branding(None, None, ThemeChoice.SYSTEM, None, True, versions)
    return Branding(
        name=company.name,
        accent_color=company.accent_color,
        default_theme=company.default_theme,
        login_message=company.login_message,
        show_logo_on_display=company.show_logo_on_display,
        asset_versions=versions,
    )
