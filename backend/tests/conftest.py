import os
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta

import pytest
from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.engine import make_url

from app.core.config import BACKEND_DIR, Settings
from app.core.database import Base, build_engine, build_session_factory
from app.main import create_app
from app.modules.identity.domain import Role
from app.modules.identity.infrastructure import User, hash_password

ORIGIN = "https://testserver"
PASSWORD = "correcto caballo 42"
ADMIN = "jefa"
# Argon2 es lento a propósito: se calcula una sola vez.
PASSWORD_HASH = hash_password(PASSWORD)
SCHEMA_HEADS = tuple(ScriptDirectory(str(BACKEND_DIR / "migrations")).get_heads())
# Puerto sin servicio: para probar sin base de datos.
UNREACHABLE_URL = "postgresql+psycopg://nobody:nothing@127.0.0.1:1/none"


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "database_url": UNREACHABLE_URL,
        "app_env": "production",
        "secret_key": "clave-ficticia-solo-para-pruebas-0123456789",
        "public_origin": ORIGIN,
    }
    return Settings(_env_file=None, **(values | overrides))  # type: ignore[arg-type]


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(make_settings())) as test_client:
        yield test_client


@pytest.fixture
def test_database_url() -> str:
    url = os.environ.get("TEST_DATABASE_URL") or dotenv_values(BACKEND_DIR / ".env").get(
        "TEST_DATABASE_URL"
    )
    if not url or "CONTRASENA" in url:
        pytest.fail("Falta TEST_DATABASE_URL en backend/.env (ver .env.example)")
    # Las pruebas borran el esquema: solo se admite una base de pruebas.
    assert str(make_url(url).database).endswith("_test"), (
        "La base de pruebas debe terminar en _test"
    )
    return url


@pytest.fixture
def alembic_config(test_database_url: str) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.attributes["database_url"] = test_database_url
    return config


class FakeClock:
    def __init__(self) -> None:
        self.now = datetime(2026, 5, 11, 12, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def engine(alembic_config: Config, test_database_url: str) -> Iterator[Engine]:
    """Base de pruebas migrada y vacía."""
    engine = build_engine(test_database_url)
    with engine.connect() as connection:
        current = MigrationContext.configure(connection).get_current_heads()
    if current != SCHEMA_HEADS:
        command.upgrade(alembic_config, "head")
    with engine.begin() as connection:
        # Con pocas filas, borrar es mucho más rápido que TRUNCATE.
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())
    yield engine
    engine.dispose()


@pytest.fixture
def company(engine: Engine) -> None:
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO company_settings (id, name, timezone)"
                " VALUES (1, 'Empresa Ficticia', 'America/Santiago')"
            )
        )


AddUser = Callable[..., User]


@pytest.fixture
def add_user(engine: Engine) -> AddUser:
    def add(username: str = "ana", role: Role = Role.OPERATOR, **values: object) -> User:
        user = User(
            username=username,
            full_name="Ana Ficticia",
            role=role,
            password_hash=PASSWORD_HASH,
            **values,
        )
        with build_session_factory(engine).begin() as db:
            db.add(user)
        return user

    return add


@pytest.fixture
def api(
    company: None, test_database_url: str, clock: FakeClock
) -> Iterator[Callable[[], TestClient]]:
    """Crea clientes independientes (navegadores distintos) sobre la misma aplicación."""
    app = create_app(make_settings(database_url=test_database_url), clock)
    yield lambda: TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN})
    app.state.engine.dispose()


@pytest.fixture
def admin(api: Callable[[], TestClient], add_user: AddUser) -> TestClient:
    """Navegador con la sesión de un administrador iniciada."""
    add_user(ADMIN, Role.ADMIN)
    client = api()
    response = client.post("/api/v1/auth/login", json={"username": ADMIN, "password": PASSWORD})
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return client
