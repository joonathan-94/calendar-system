from sqlalchemy import CheckConstraint, SmallInteger
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class CompanySettings(TimestampMixin, Base):
    """Datos de la única empresa de la instancia (DR-01)."""

    __tablename__ = "company_settings"
    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    name: Mapped[str]
    timezone: Mapped[str]
