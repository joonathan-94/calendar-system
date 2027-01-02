from collections.abc import Callable
from datetime import UTC, datetime

from sqlalchemy import DateTime, Engine, MetaData, Text, create_engine, func
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.errors import AppError

SessionFactory = sessionmaker[Session]
# Interbloqueo y fallo de serialización: repetir la transacción suele resolverlos.
RETRYABLE = {"40P01", "40001"}
Clock = Callable[[], datetime]


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_N_name)s",
            "uq": "uq_%(table_name)s_%(column_0_N_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )
    type_annotation_map = {datetime: DateTime(timezone=True), str: Text()}


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


def build_engine(url: str) -> Engine:
    # hide_parameters evita que los valores lleguen a los registros.
    return create_engine(
        url, pool_pre_ping=True, hide_parameters=True, connect_args={"connect_timeout": 3}
    )


def build_session_factory(engine: Engine) -> SessionFactory:
    return sessionmaker(engine, expire_on_commit=False)


def run_transaction[T](sessions: SessionFactory, work: Callable[[Session], T]) -> T:
    """Ejecuta la transacción completa y la repite una vez si choca con otra (docs/07 §5)."""
    for _ in range(2):
        try:
            with sessions.begin() as db:
                return work(db)
        except DBAPIError as error:
            if getattr(error.orig, "sqlstate", None) not in RETRYABLE:
                raise
    raise AppError(409, "CONCURRENCY_CONFLICT", "Otra operación simultánea lo impidió")
