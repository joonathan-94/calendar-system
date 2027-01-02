import logging

from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from fastapi import APIRouter, Request
from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import BACKEND_DIR
from app.core.errors import AppError

logger = logging.getLogger("app.health")
router = APIRouter(prefix="/health", tags=["health"])


def _migrations_up_to_date(engine: Engine) -> bool:
    expected = set(ScriptDirectory(str(BACKEND_DIR / "migrations")).get_heads())
    with engine.connect() as connection:
        return set(MigrationContext.configure(connection).get_current_heads()) == expected


@router.get("/live")
def live() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/ready")
def ready(request: Request) -> dict[str, str]:
    try:
        up_to_date = _migrations_up_to_date(request.app.state.engine)
    except SQLAlchemyError as exc:
        logger.warning("database_unavailable", extra={"error": type(exc).__name__})
        up_to_date = False
    else:
        if not up_to_date:
            logger.warning("migrations_pending")
    if not up_to_date:
        raise AppError(503, "NOT_READY", "El servicio no está listo")
    return {"status": "ok"}
