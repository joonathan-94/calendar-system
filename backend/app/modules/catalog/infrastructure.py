import uuid

from sqlalchemy import CheckConstraint, ForeignKey, Index, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin
from app.modules.availability.infrastructure import AvailabilityRule


class CalendarResource(TimestampMixin, Base):
    """Qué recursos atienden un calendario. Se desactiva, no se borra."""

    __tablename__ = "calendar_resources"

    calendar_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("calendars.id"), primary_key=True)
    resource_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("resources.id"), primary_key=True, index=True
    )
    is_active: Mapped[bool] = mapped_column(default=True)


class Calendar(TimestampMixin, Base):
    __tablename__ = "calendars"
    __table_args__ = (
        Index("uq_calendars_name_lower", func.lower("name"), unique=True),
        CheckConstraint("block_minutes BETWEEN 5 AND 480 AND block_minutes % 5 = 0", name="block"),
        CheckConstraint(
            "slot_step_minutes BETWEEN 5 AND 480 AND slot_step_minutes % 5 = 0", name="step"
        ),
        CheckConstraint(
            "buffer_minutes BETWEEN 0 AND 240 AND buffer_minutes % 5 = 0", name="buffer"
        ),
        CheckConstraint("max_blocks BETWEEN 1 AND 12", name="max_blocks"),
        CheckConstraint("change_window_minutes >= 0", name="change_window"),
        CheckConstraint("min_notice_minutes >= 0", name="min_notice"),
        CheckConstraint("max_advance_days BETWEEN 1 AND 730", name="max_advance"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str]
    description: Mapped[str | None]
    color: Mapped[str]
    block_minutes: Mapped[int]
    slot_step_minutes: Mapped[int]
    buffer_minutes: Mapped[int]
    max_blocks: Mapped[int]
    change_window_minutes: Mapped[int]
    min_notice_minutes: Mapped[int]
    max_advance_days: Mapped[int]
    allow_no_show: Mapped[bool]
    day_flow_enabled: Mapped[bool]
    show_subject_on_display: Mapped[bool]
    is_active: Mapped[bool] = mapped_column(default=True)
    links: Mapped[list[CalendarResource]] = relationship(lazy="selectin")

    @property
    def resource_ids(self) -> list[uuid.UUID]:
        return sorted(link.resource_id for link in self.links if link.is_active)


class Resource(TimestampMixin, Base):
    __tablename__ = "resources"
    __table_args__ = (Index("uq_resources_name_lower", func.lower("name"), unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str]
    timezone: Mapped[str | None]
    is_active: Mapped[bool] = mapped_column(default=True)
    rules: Mapped[list[AvailabilityRule]] = relationship(
        lazy="selectin",
        cascade="all, delete-orphan",
        order_by=(AvailabilityRule.weekday, AvailabilityRule.start_minute),
    )

    @property
    def has_schedule(self) -> bool:
        return bool(self.rules)
