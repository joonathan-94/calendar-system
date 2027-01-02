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


def test_existing_users_receive_a_username(alembic_config: Config, engine: Engine) -> None:
    command.downgrade(alembic_config, "0002")
    emails = ["Tony.Soprano@a.example", "tony_soprano@b.example", "ñ@c.example", "ana@d.example"]
    with engine.begin() as connection:
        for position, email in enumerate(emails):
            connection.execute(
                text(
                    "INSERT INTO users (id, email, full_name, password_hash, role, is_active,"
                    " must_change_password, failed_login_count, created_at)"
                    " VALUES (gen_random_uuid(), :email, 'X', 'x', 'admin', true, false, 0,"
                    " now() + make_interval(secs => :position))"
                ),
                {"email": email, "position": position},
            )

    command.upgrade(alembic_config, "head")

    with engine.connect() as connection:
        found = connection.execute(text("SELECT username FROM users ORDER BY created_at"))
        assert found.scalars().all() == ["tony.soprano", "tony.soprano2", "usuario", "ana"]
