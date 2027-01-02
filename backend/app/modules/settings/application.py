from dataclasses import dataclass

from app.core.database import SessionFactory
from app.modules.settings.infrastructure import CompanySettings


@dataclass(frozen=True)
class SettingsService:
    sessions: SessionFactory

    def get(self) -> CompanySettings:
        with self.sessions() as db:
            return db.get_one(CompanySettings, 1)

    def update(self, name: str | None, timezone: str | None) -> CompanySettings:
        with self.sessions.begin() as db:
            company = db.get_one(CompanySettings, 1, with_for_update=True)
            if name is not None:
                company.name = name
            if timezone is not None:
                company.timezone = timezone
            return company
