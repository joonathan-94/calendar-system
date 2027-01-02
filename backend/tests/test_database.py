from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.database import Base, build_engine
from app.main import create_app
from tests.conftest import make_settings


def _has_btree_gist(url: str) -> bool:
    engine = build_engine(url)
    with engine.connect() as connection:
        query = text("SELECT count(*) FROM pg_extension WHERE extname = 'btree_gist'")
        found = connection.execute(query).scalar_one()
    engine.dispose()
    return bool(found)


def test_migrations_go_up_down_and_up(alembic_config: Config, test_database_url: str) -> None:
    command.downgrade(alembic_config, "base")
    assert not _has_btree_gist(test_database_url)

    command.upgrade(alembic_config, "head")
    assert _has_btree_gist(test_database_url)

    command.downgrade(alembic_config, "-1")
    command.upgrade(alembic_config, "head")
    assert _has_btree_gist(test_database_url)


def test_ready_depends_on_migrations(alembic_config: Config, test_database_url: str) -> None:
    app = create_app(make_settings(database_url=test_database_url))
    with TestClient(app) as client:
        command.downgrade(alembic_config, "base")
        assert client.get("/health/ready").status_code == 503

        command.upgrade(alembic_config, "head")
        assert client.get("/health/ready").status_code == 200


def test_models_match_migrations(engine: Engine) -> None:
    with engine.connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []
