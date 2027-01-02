import uuid
from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey, Index, SmallInteger
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class AvailabilityRule(TimestampMixin, Base):
    """Tramo semanal de atención. La exclusión de tramos superpuestos está en la migración 0005."""

    __tablename__ = "availability_rules"
    __table_args__ = (
        CheckConstraint("weekday BETWEEN 1 AND 7", name="weekday"),
        CheckConstraint(
            "start_minute >= 0 AND end_minute <= 1440 AND start_minute < end_minute",
            name="minutes",
        ),
        Index(None, "resource_id", "weekday"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"))
    weekday: Mapped[int] = mapped_column(SmallInteger)
    start_minute: Mapped[int] = mapped_column(SmallInteger)
    end_minute: Mapped[int] = mapped_column(SmallInteger)


class AvailabilityBlock(TimestampMixin, Base):
    """Fechas locales sin atención. Sin recurso, rige para toda la empresa (DR-35)."""

    __tablename__ = "availability_blocks"
    __table_args__ = (
        CheckConstraint("ends_on >= starts_on", name="dates"),
        CheckConstraint(
            "(start_minute IS NULL AND end_minute IS NULL) OR COALESCE("
            "start_minute >= 0 AND end_minute <= 1440 AND start_minute < end_minute, false)",
            name="minutes",
        ),
        Index(None, "starts_on", "ends_on"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    resource_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("resources.id"))
    starts_on: Mapped[date]
    ends_on: Mapped[date]
    start_minute: Mapped[int | None] = mapped_column(SmallInteger)
    end_minute: Mapped[int | None] = mapped_column(SmallInteger)
    reason: Mapped[str | None]
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
