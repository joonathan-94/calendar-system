from collections.abc import Iterator

import pytest
from alembic.config import Config
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from sqlalchemy.engine import make_url

from app.core.config import BACKEND_DIR, Settings
from app.main import create_app

# Puerto sin servicio: para probar sin base de datos.
UNREACHABLE_URL = "postgresql+psycopg://nobody:nothing@127.0.0.1:1/none"


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {"database_url": UNREACHABLE_URL, "app_env": "production"}
    return Settings(_env_file=None, **(values | overrides))  # type: ignore[arg-type]


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(make_settings())) as test_client:
        yield test_client


@pytest.fixture
def test_database_url() -> str:
    import os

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
