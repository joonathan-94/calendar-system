from dataclasses import dataclass

from sqlalchemy import select

from app.core.database import Clock, SessionFactory
from app.modules.availability.affected import count_newly_affected
from app.modules.catalog.infrastructure import Resource
from app.modules.settings.infrastructure import CompanySettings


@dataclass(frozen=True)
class SettingsService:
    sessions: SessionFactory
    clock: Clock

    def get(self) -> CompanySettings:
        with self.sessions() as db:
            return db.get_one(CompanySettings, 1)

    def update(self, name: str | None, timezone: str | None) -> tuple[CompanySettings, int]:
        """También devuelve cuántas reservas dejó fuera un cambio de zona horaria (DR-36)."""
        with self.sessions.begin() as db:
            company = db.get_one(CompanySettings, 1, with_for_update=True)
            if name is not None:
                company.name = name
            if timezone is None or timezone == company.timezone:
                return company, 0
            # Orden fijo, igual que un bloqueo de toda la empresa (docs/07 §3).
            heirs = db.scalars(
                select(Resource.id)
                .where(Resource.timezone.is_(None))
                .order_by(Resource.id)
                .with_for_update()
            ).all()

            def change() -> None:
                company.timezone = timezone

            return company, count_newly_affected(db, self.clock(), heirs, change)
