import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    ColumnElement,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Select,
    SmallInteger,
    exists,
    func,
    select,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import (
    InstrumentedAttribute,
    Mapped,
    Session,
    joinedload,
    mapped_column,
    relationship,
)

from app.core.database import Base, TimestampMixin
from app.core.errors import AppError
from app.modules.bookings.domain import FieldValue
from app.modules.catalog.infrastructure import Calendar, Resource
from app.modules.identity.domain import Actor, Permission
from app.modules.identity.infrastructure import User


class Booking(TimestampMixin, Base):
    """Ocupación de un recurso. La exclusión de solapamientos está en la migración 0008 (DR-17)."""

    __tablename__ = "bookings"
    __table_args__ = (
        ForeignKeyConstraint(
            ["calendar_id", "resource_id"],
            ["calendar_resources.calendar_id", "calendar_resources.resource_id"],
            name="fk_bookings_calendar_resource",
        ),
        CheckConstraint("char_length(subject) BETWEEN 1 AND 120", name="subject"),
        CheckConstraint("end_at > start_at AND occupied_until >= end_at", name="interval"),
        CheckConstraint("blocks >= 1", name="blocks"),
        CheckConstraint(
            "status IN ('confirmed', 'cancelled', 'completed', 'no_show')", name="status"
        ),
        CheckConstraint(
            "service_started_at IS NULL OR arrived_at IS NOT NULL",
            name="day_flow",
        ),
        CheckConstraint("jsonb_typeof(extra_data) = 'object'", name="extra_data"),
        Index(None, "start_at"),
        Index(None, "resource_id", "start_at"),
        Index(None, "requested_by_user_id", "start_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    calendar_id: Mapped[uuid.UUID]
    resource_id: Mapped[uuid.UUID]
    requested_by_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    subject: Mapped[str]
    start_at: Mapped[datetime]
    end_at: Mapped[datetime]
    occupied_until: Mapped[datetime]
    blocks: Mapped[int] = mapped_column(SmallInteger)
    status: Mapped[str]
    arrived_at: Mapped[datetime | None]
    service_started_at: Mapped[datetime | None]
    extra_data: Mapped[dict[str, FieldValue]] = mapped_column(JSONB)
    version: Mapped[int]

    calendar: Mapped[Calendar] = relationship(
        primaryjoin="foreign(Booking.calendar_id) == Calendar.id", viewonly=True
    )
    resource: Mapped[Resource] = relationship(
        primaryjoin="foreign(Booking.resource_id) == Resource.id", viewonly=True
    )
    requested_by: Mapped[User] = relationship(viewonly=True)


class BookingEvent(Base):
    """Historial de una reserva. Solo se agregan filas (DR-22)."""

    __tablename__ = "booking_events"
    __table_args__ = (Index(None, "booking_id", "occurred_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("bookings.id"))
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    event_type: Mapped[str]
    previous_values: Mapped[dict[str, object]] = mapped_column(JSONB)
    reason: Mapped[str | None]
    outside_window: Mapped[bool]
    occurred_at: Mapped[datetime]

    actor: Mapped[User] = relationship(viewonly=True)


# Sin la extensión `unaccent`: basta con las letras del español y sus vecinas.
ACCENTED = "ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç"
PLAIN = "aaaaeeeeiiiioooouuuunc" * 2


def mentions(word: str) -> ColumnElement[bool]:
    """Si aparece en el cliente o asunto o en un dato del formulario, sin tildes ni mayúsculas."""

    def plain(text: ColumnElement[str] | InstrumentedAttribute[str]) -> ColumnElement[str]:
        return func.lower(func.translate(text, ACCENTED, PLAIN))

    sought = word.translate(str.maketrans(ACCENTED, PLAIN)).lower()
    # Solo los valores: el nombre del campo está en todas las reservas del calendario.
    form = func.jsonb_each_text(Booking.extra_data).table_valued("key", "value").alias("form")
    in_form = (
        exists().select_from(form).where(plain(form.c.value).contains(sought, autoescape=True))
    )
    return plain(Booking.subject).contains(sought, autoescape=True) | in_form


def bookings_with_names() -> Select[Booking]:
    """Con su calendario y recurso. No filtra por persona: úsela solo tras acotar qué se entrega."""
    return select(Booking).options(
        joinedload(Booking.calendar).lazyload(Calendar.links),
        joinedload(Booking.resource).lazyload(Resource.rules),
    )


def visible_bookings(actor: Actor) -> Select[Booking]:
    """Las que la persona puede ver, con los nombres que se muestran (DR-40)."""
    query = bookings_with_names().options(joinedload(Booking.requested_by))
    if not actor.can(Permission.BOOKINGS_READ_ALL):
        query = query.where(Booking.requested_by_user_id == actor.id)
    return query


def require_visible(db: Session, booking_id: uuid.UUID, actor: Actor) -> None:
    """Solo comprueba el acceso, sin cargar ni refrescar objetos."""
    query = visible_bookings(actor).where(Booking.id == booking_id)
    if db.scalar(query.with_only_columns(Booking.id)) is None:
        raise AppError(404, "NOT_FOUND", "No encontrado")


def get_visible(db: Session, booking_id: uuid.UUID, actor: Actor, *, lock: bool = False) -> Booking:
    """Una reserva ajena responde igual que una inexistente."""
    query = visible_bookings(actor).where(Booking.id == booking_id)
    if lock:
        query = query.with_for_update(of=Booking)
    booking = db.scalars(query.execution_options(populate_existing=True)).one_or_none()
    if booking is None:
        raise AppError(404, "NOT_FOUND", "No encontrado")
    return booking
